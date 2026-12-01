import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ApiError } from '@finvault/api-client'
import {
  ALL_PAYMENT_STATUSES,
  PaymentContractError,
  classifyPaymentStatus,
  isTerminalPaymentStatus,
  parseP2pCheckoutDto,
  parsePaymentRecordDto,
} from '../apps/mobile/src/features/payment/payment.schema'
import {
  computeConfirmViewModel,
  computePaymentReceiptViewModel,
  computeQuoteReviewViewModel,
  describePaymentError,
  formatPaymentVietnamTime,
  generateSecureIdempotencyKey,
} from '../apps/mobile/src/features/payment/payment.adapter'
import {
  cancelPinRequest,
  checkActivePaymentStatus,
  clearPaymentFlowCache,
  getPaymentFlowSnapshot,
  hasPaymentFlowInRam,
  openPinVerification,
  performP2pQuote,
  performRecipientLookup,
  resetPaymentFlowForNewTransfer,
  submitP2pCheckout,
  submitPaymentConfirmation,
  updateTransferDraft,
} from '../apps/mobile/src/features/payment/payment.query'

const SENDER_UUID = '11111111-1111-4111-8111-111111111111'
const RECIPIENT_UUID = '22222222-2222-4222-8222-222222222222'
const OTHER_USER_UUID = '33333333-3333-4333-8333-333333333333'
const PAYMENT_ID_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const PAYMENT_ID_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

function createDeferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function createKeySequence(prefix: string = '00000000-0000-4000-8000-') {
  let seq = 0
  return () => {
    seq += 1
    return `${prefix}${String(seq).padStart(12, '0')}`
  }
}

async function prepareValidQuoteForCheckout(options: {
  ownerId?: string
  recipientId?: string
  recipientMaskedName?: string
  amount?: string
  fee?: string | number
  note?: string
  now: number
  quoteTtlMs?: number
}) {
  const ownerId = options.ownerId ?? SENDER_UUID
  const recipientId = options.recipientId ?? RECIPIENT_UUID
  const maskedName = options.recipientMaskedName ?? 'NGUYỄN V. A.'
  const amount = options.amount ?? '275000'
  const fee = options.fee ?? 0
  const note = options.note ?? 'Thanh toán tiền ăn trưa'
  const ttlMs = options.quoteTtlMs ?? 60_000

  updateTransferDraft(ownerId, {
    recipientQuery: '0901234567',
    amount,
    note,
  })

  await performRecipientLookup(ownerId, {
    now: options.now,
    deps: {
      getOwnerId: () => ownerId,
      now: () => options.now,
      lookupUser: async () => ({
        authUserId: recipientId,
        maskedName,
      }),
    },
  })

  await performP2pQuote(ownerId, {
    now: options.now,
    deps: {
      getOwnerId: () => ownerId,
      now: () => options.now,
      requestQuote: async () => ({
        destinationUserId: recipientId,
        amount: `${amount}.00`,
        fee,
        expiresAt: new Date(options.now + ttlMs).toISOString(),
      }),
    },
  })
}

// ============================================================================
// 1. T13 — Checkout Deduplication, Idempotency-Key Lifecycle & Unknown Recovery
// ============================================================================

test('1. T13 Checkout & Idempotency: deduplicates rapid double-taps, reuses key across indeterminate errors & expired K04 quotes, blocks draft edits while unknown, and rotates key after deterministic rejections', async () => {
  clearPaymentFlowCache()
  let currentNow = Date.parse('2026-12-01T08:00:00.000Z')
  const nextKey = createKeySequence()

  //Verify CSPRNG UUID helper works in Node without Math.random()
  const csprngSample = generateSecureIdempotencyKey()
  assert.match(
    csprngSample,
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
  )

  await prepareValidQuoteForCheckout({ now: currentNow, amount: '150000', note: 'Đợt 1' })

  // 1A. Rapid double-tap while checkout is in-flight -> 1 HTTP call, 1 Idempotency-Key
  const inFlightHold = createDeferred<unknown>()
  const seenKeys: string[] = []
  let checkoutHttpCalls = 0

  const holdDeps = {
    getOwnerId: () => SENDER_UUID,
    now: () => currentNow,
    generateIdempotencyKey: nextKey,
    refreshWalletData: async () => {},
    checkoutP2p: async (
      _payload: { destinationUserId: string; amount: string; note?: string },
      key: string
    ) => {
      checkoutHttpCalls += 1
      seenKeys.push(key)
      return inFlightHold.promise
    },
  }

  const tap1 = submitP2pCheckout(SENDER_UUID, { deps: holdDeps, now: currentNow })
  const tap2 = submitP2pCheckout(SENDER_UUID, { deps: holdDeps, now: currentNow })
  assert.equal(getPaymentFlowSnapshot(SENDER_UUID).checkoutAttempt.phase, 'submitting')

  inFlightHold.resolve({
    id: PAYMENT_ID_1,
    status: 'PENDING',
    amount: '150000.00',
    holdExpiresAt: new Date(currentNow + 300_000).toISOString(),
    replayed: false,
  })

  const [res1, res2] = await Promise.all([tap1, tap2])
  assert.equal(checkoutHttpCalls, 1, 'rapid double-tap must fire exactly 1 checkout request')
  assert.equal(seenKeys.length, 1)
  assert.equal(res1?.payment.id, PAYMENT_ID_1)
  assert.equal(res2?.payment.id, PAYMENT_ID_1)

  // 1B. Calling submitP2pCheckout again when already 'ready' -> 0 new HTTP requests, same paymentId
  const tapAfterReady = await submitP2pCheckout(SENDER_UUID, { deps: holdDeps, now: currentNow })
  assert.equal(checkoutHttpCalls, 1, 'ready state must reuse held payment without new request')
  assert.equal(tapAfterReady?.payment.id, PAYMENT_ID_1)

  // 1C. Indeterminate checkout errors (network / timeout / 503 WALLET_UNAVAILABLE / 409 IDEMPOTENCY_REQUEST_IN_PROGRESS)
  //     -> phase 'unknown', locks draft edits, retries with SAME key even after K04 quote expires, accepts replayed: true
  clearPaymentFlowCache()
  currentNow = Date.parse('2026-12-01T08:10:00.000Z')
  await prepareValidQuoteForCheckout({
    now: currentNow,
    amount: '220000',
    note: 'Kiểm thử giữ key',
    quoteTtlMs: 30_000,
  })

  const retryPayloads: Array<{
    key: string
    payload: { destinationUserId: string; amount: string; note?: string }
  }> = []
  const indeterminateSequence: Array<() => Promise<unknown>> = [
    async () => {
      throw new ApiError(0, 'NETWORK_ERROR', 'Network disconnected', { isNetwork: true })
    },
    async () => {
      throw new ApiError(503, 'WALLET_UNAVAILABLE', 'Wallet service busy')
    },
    async () => {
      throw new ApiError(409, 'IDEMPOTENCY_REQUEST_IN_PROGRESS', 'Still holding')
    },
    async () => ({
      id: PAYMENT_ID_1,
      status: 'PENDING',
      amount: '220000.00',
      userId: SENDER_UUID,
      destinationUserId: RECIPIENT_UUID,
      holdExpiresAt: new Date(currentNow + 300_000).toISOString(),
      replayed: true,
    }),
  ]

  let seqIdx = 0
  const retryDeps = {
    getOwnerId: () => SENDER_UUID,
    now: () => currentNow,
    generateIdempotencyKey: nextKey,
    refreshWalletData: async () => {},
    checkoutP2p: async (
      payload: { destinationUserId: string; amount: string; note?: string },
      key: string
    ) => {
      retryPayloads.push({ key, payload })
      const handler = indeterminateSequence[seqIdx]
      seqIdx += 1
      return handler()
    },
  }

  // Attempt 1 fails with NETWORK_ERROR -> enters 'unknown'
  const attempt1 = await submitP2pCheckout(SENDER_UUID, { deps: retryDeps, now: currentNow })
  assert.equal(attempt1, null)
  const snapUnknown = getPaymentFlowSnapshot(SENDER_UUID)
  assert.equal(snapUnknown.checkoutAttempt.phase, 'unknown')
  const originalKey = snapUnknown.checkoutAttempt.idempotencyKey
  assert.ok(originalKey)

  // Attempting to edit recipient, amount, or note while 'unknown' is strictly blocked
  updateTransferDraft(SENDER_UUID, {
    recipientQuery: '0999888777',
    amount: '999000',
    note: 'Đã sửa trộm',
  })
  const afterBlockedEdit = getPaymentFlowSnapshot(SENDER_UUID)
  assert.equal(afterBlockedEdit.draft.recipientQuery, '0901234567')
  assert.equal(afterBlockedEdit.draft.amount, '220000')
  assert.equal(afterBlockedEdit.draft.note, 'Kiểm thử giữ key')
  assert.equal(resetPaymentFlowForNewTransfer(SENDER_UUID), false, 'must block reset while unknown')

  // Advance clock +90s past K04 quote expiration (30s TTL) -> retry MUST still succeed with SAME key & intentSnapshot!
  currentNow += 90_000
  const quoteVmWhileUnknown = computeQuoteReviewViewModel(
    getPaymentFlowSnapshot(SENDER_UUID),
    currentNow
  )
  assert.equal(quoteVmWhileUnknown.canSubmitQuote, true)

  // Attempt 2 (503 WALLET_UNAVAILABLE) & Attempt 3 (409 IDEMPOTENCY_REQUEST_IN_PROGRESS) keep 'unknown'
  assert.equal(await submitP2pCheckout(SENDER_UUID, { deps: retryDeps, now: currentNow }), null)
  assert.equal(getPaymentFlowSnapshot(SENDER_UUID).checkoutAttempt.phase, 'unknown')

  assert.equal(await submitP2pCheckout(SENDER_UUID, { deps: retryDeps, now: currentNow }), null)
  assert.equal(getPaymentFlowSnapshot(SENDER_UUID).checkoutAttempt.phase, 'unknown')

  // Attempt 4 succeeds with replayed: true -> resolves to PAYMENT_ID_1 using the exact same Idempotency-Key
  const recovered = await submitP2pCheckout(SENDER_UUID, { deps: retryDeps, now: currentNow })
  assert.equal(recovered?.payment.id, PAYMENT_ID_1)
  assert.equal(recovered?.payment.replayed, true)
  assert.equal(retryPayloads.length, 4)
  assert.ok(retryPayloads.every((item) => item.key === originalKey))
  assert.ok(
    retryPayloads.every(
      (item) =>
        item.payload.destinationUserId === RECIPIENT_UUID &&
        item.payload.amount === '220000' &&
        item.payload.note === 'Kiểm thử giữ key'
    )
  )

  // 1D. Deterministic rejections (400 INSUFFICIENT_FUNDS, 422 LIMIT_EXCEEDED, 409 CHECKOUT_FAILED)
  //     -> phase 'rejected' and next attempt issues a BRAND-NEW Idempotency-Key
  const deterministicErrors = [
    new ApiError(400, 'INSUFFICIENT_FUNDS', 'Insufficient available funds'),
    new ApiError(422, 'LIMIT_EXCEEDED', 'Daily limit exceeded', undefined, {
      limitType: 'PER_DAY',
      limit: '5000000',
      remaining: '100000',
    }),
    new ApiError(409, 'CHECKOUT_FAILED', 'Previous key permanently failed'),
  ]

  const keysAcrossDeterministicRetries: string[] = []
  for (const detErr of deterministicErrors) {
    clearPaymentFlowCache()
    await prepareValidQuoteForCheckout({ now: currentNow, amount: '180000' })

    const failedAttempt = await submitP2pCheckout(SENDER_UUID, {
      now: currentNow,
      deps: {
        getOwnerId: () => SENDER_UUID,
        now: () => currentNow,
        generateIdempotencyKey: nextKey,
        checkoutP2p: async (_p, key) => {
          keysAcrossDeterministicRetries.push(key)
          throw detErr
        },
      },
    })
    assert.equal(failedAttempt, null)
    const rejectedSnap = getPaymentFlowSnapshot(SENDER_UUID)
    assert.equal(rejectedSnap.checkoutAttempt.phase, 'rejected')
    assert.equal(rejectedSnap.checkoutAttempt.idempotencyKey, null)

    // Immediate next attempt with same valid quote MUST generate a fresh key
    const freshSuccess = await submitP2pCheckout(SENDER_UUID, {
      now: currentNow,
      deps: {
        getOwnerId: () => SENDER_UUID,
        now: () => currentNow,
        generateIdempotencyKey: nextKey,
        refreshWalletData: async () => {},
        checkoutP2p: async (_p, key) => {
          keysAcrossDeterministicRetries.push(key)
          return {
            id: PAYMENT_ID_2,
            status: 'PENDING',
            amount: '180000.00',
            holdExpiresAt: new Date(currentNow + 300_000).toISOString(),
            replayed: false,
          }
        },
      },
    })
    assert.equal(freshSuccess?.payment.id, PAYMENT_ID_2)
  }

  // Every single call across the 3 pairs (6 calls total) must have used a distinct key
  assert.equal(new Set(keysAcrossDeterministicRetries).size, 6)
})

// ============================================================================
// 2. T13 — Canonical PIN Amount, C07 Mismatch Guard & One-Time Token Hygiene
// ============================================================================

test('2. T13 Amount & One-Time Token: strips .00 for PaymentPinRequest, locks on C07 checkout mismatch, consumes requestId once without storing token, handles cancel/reopen, and recovers TXN_TOKEN_EXPIRED', async () => {
  clearPaymentFlowCache()
  const now = Date.parse('2026-12-01T09:00:00.000Z')
  const nextKey = createKeySequence('11111111-2222-4333-8444-')

  // 2A. Checkout returning mismatched amount or destinationUserId -> 'contract-error', NO PIN request, NO new checkout, refreshes wallet
  for (const mismatchCase of [
    { amount: '999000.00', destinationUserId: RECIPIENT_UUID },
    { amount: '125000.00', destinationUserId: OTHER_USER_UUID },
  ]) {
    clearPaymentFlowCache()
    await prepareValidQuoteForCheckout({ now, amount: '125000', fee: '1000.00' })

    let walletRefreshCount = 0
    let checkoutCalls = 0
    const mismatchResult = await submitP2pCheckout(SENDER_UUID, {
      now,
      deps: {
        getOwnerId: () => SENDER_UUID,
        now: () => now,
        generateIdempotencyKey: nextKey,
        refreshWalletData: async (ownerId, scope) => {
          assert.equal(ownerId, SENDER_UUID)
          assert.deepEqual(scope, { wallet: true, ledger: false })
          walletRefreshCount += 1
        },
        checkoutP2p: async () => {
          checkoutCalls += 1
          return {
            id: PAYMENT_ID_1,
            status: 'PENDING',
            amount: mismatchCase.amount,
            destinationUserId: mismatchCase.destinationUserId,
            holdExpiresAt: new Date(now + 300_000).toISOString(),
            replayed: false,
          }
        },
      },
    })

    assert.equal(mismatchResult, null)
    const snap = getPaymentFlowSnapshot(SENDER_UUID)
    assert.equal(snap.checkoutAttempt.phase, 'contract-error')
    assert.equal(snap.execution.activePinRequestId, null)
    assert.equal(walletRefreshCount, 1, 'must refresh wallet even when hold mismatched')

    const confirmVm = computeConfirmViewModel(snap, now, true)
    assert.equal(confirmVm.phase, 'contract-error')
    assert.equal(confirmVm.pinRequest, null)
    assert.equal(confirmVm.canOpenPin, false)

    // Calling submitP2pCheckout again when in contract-error must NOT send another checkout
    const blockedRetry = await submitP2pCheckout(SENDER_UUID, {
      now,
      deps: {
        getOwnerId: () => SENDER_UUID,
        checkoutP2p: async () => {
          checkoutCalls += 1
          return {}
        },
      },
    })
    assert.equal(blockedRetry, null)
    assert.equal(checkoutCalls, 1)
  }

  // 2B. payment.amount = "125000.00" -> PaymentPinRequest.amount === "125000" (canonical integer string)
  clearPaymentFlowCache()
  await prepareValidQuoteForCheckout({
    now,
    amount: '125000',
    fee: '1500.00',
    recipientMaskedName: 'LÊ THỊ H.',
  })

  let checkoutCount = 0
  const checkoutOk = await submitP2pCheckout(SENDER_UUID, {
    now,
    deps: {
      getOwnerId: () => SENDER_UUID,
      now: () => now,
      generateIdempotencyKey: nextKey,
      refreshWalletData: async () => {},
      checkoutP2p: async () => {
        checkoutCount += 1
        return {
          id: PAYMENT_ID_1,
          status: 'PENDING',
          amount: '125000.00',
          holdExpiresAt: new Date(now + 300_000).toISOString(),
          replayed: false,
        }
      },
    },
  })

  assert.ok(checkoutOk?.pinRequest)
  assert.equal(checkoutOk.pinRequest.paymentId, PAYMENT_ID_1)
  assert.equal(checkoutOk.pinRequest.amount, '125000')
  assert.equal(checkoutOk.pinRequest.fee, '1500')
  assert.equal(checkoutOk.pinRequest.totalDebit, '126500')
  assert.equal(checkoutOk.pinRequest.recipientMaskedName, 'LÊ THỊ H.')

  // Verify awaiting-d05 state when parent hasn't wired onRequestPin yet
  const awaitingD05Vm = computeConfirmViewModel(getPaymentFlowSnapshot(SENDER_UUID), now, false)
  assert.equal(awaitingD05Vm.phase, 'awaiting-d05')
  assert.equal(awaitingD05Vm.canOpenPin, false)

  // 2C. Cancel PIN -> returns to 'awaiting-pin' with new requestId; reopen uses SAME paymentId with 0 new checkouts
  const initialRequestId = checkoutOk.pinRequest.requestId
  const afterCancelReq = cancelPinRequest(SENDER_UUID, initialRequestId, {
    generateIdempotencyKey: nextKey,
  })
  assert.ok(afterCancelReq)
  assert.notEqual(afterCancelReq.requestId, initialRequestId)
  assert.equal(afterCancelReq.paymentId, PAYMENT_ID_1)
  assert.equal(getPaymentFlowSnapshot(SENDER_UUID).execution.phase, 'awaiting-pin')

  const reopenedReq = openPinVerification(SENDER_UUID, { generateIdempotencyKey: nextKey })
  assert.equal(reopenedReq?.paymentId, PAYMENT_ID_1)
  assert.equal(reopenedReq?.requestId, afterCancelReq.requestId)
  assert.equal(checkoutCount, 1, 'reopening PIN must not trigger a new p2pCheckout')

  // Submitting with the cancelled initialRequestId is blocked locally without network calls
  let confirmNetworkCalls = 0
  const rejectedOldReq = await submitPaymentConfirmation(
    SENDER_UUID,
    initialRequestId,
    'ephemeral-jwt-for-cancelled-req',
    {
      now,
      deps: {
        getOwnerId: () => SENDER_UUID,
        confirmPayment: async () => {
          confirmNetworkCalls += 1
          return { status: 'SUCCESS' }
        },
      },
    }
  )
  assert.equal(rejectedOldReq, null)
  assert.equal(confirmNetworkCalls, 0)

  // 2D. TXN_TOKEN_EXPIRED while GET /payments/:id is still PENDING (workflow: 'IDLE') and unexpired
  //     -> transitions to 'pin-required' with a brand-new requestId for the SAME paymentId
  const expiredTokenRecord = await submitPaymentConfirmation(
    SENDER_UUID,
    reopenedReq!.requestId,
    'ephemeral-expired-jti-001',
    {
      now,
      deps: {
        getOwnerId: () => SENDER_UUID,
        now: () => now,
        generateIdempotencyKey: nextKey,
        confirmPayment: async (_id, headerValue) => {
          confirmNetworkCalls += 1
          assert.equal(headerValue, 'ephemeral-expired-jti-001')
          throw new ApiError(401, 'TXN_TOKEN_EXPIRED', 'Transaction token expired')
        },
        getPaymentById: async (id) => {
          assert.equal(id, PAYMENT_ID_1)
          return {
            id: PAYMENT_ID_1,
            userId: SENDER_UUID,
            status: 'PENDING',
            amount: '125000.00',
            destinationUserId: RECIPIENT_UUID,
            workflow: 'IDLE',
            failureCode: null,
            failureReason: null,
            holdExpiresAt: new Date(now + 240_000).toISOString(),
            createdAt: new Date(now).toISOString(),
            updatedAt: new Date(now + 2000).toISOString(),
          }
        },
      },
    }
  )
  assert.equal(expiredTokenRecord?.status, 'PENDING')
  const pinRequiredSnap = getPaymentFlowSnapshot(SENDER_UUID)
  assert.equal(pinRequiredSnap.execution.phase, 'pin-required')
  assert.equal(pinRequiredSnap.execution.paymentId, PAYMENT_ID_1)
  assert.ok(pinRequiredSnap.execution.activePinRequestId)
  assert.notEqual(pinRequiredSnap.execution.activePinRequestId, reopenedReq!.requestId)

  // 2E. Submit valid confirmation: sends X-Transaction-Token once, blocks duplicate submit for same requestId,
  //     and NEVER stores the token string anywhere in snapshot/state
  const freshRequestId = pinRequiredSnap.execution.activePinRequestId!
  const oneTimeSecretValue = 'jti-secret-value-must-never-persist-987654'
  const headersSeen: string[] = []

  const confirmed = await submitPaymentConfirmation(
    SENDER_UUID,
    freshRequestId,
    oneTimeSecretValue,
    {
      now,
      deps: {
        getOwnerId: () => SENDER_UUID,
        now: () => now,
        refreshWalletData: async () => {},
        confirmPayment: async (id, headerVal) => {
          confirmNetworkCalls += 1
          assert.equal(id, PAYMENT_ID_1)
          headersSeen.push(headerVal)
          return { status: 'SUCCESS' }
        },
        getPaymentById: async () => ({
          id: PAYMENT_ID_1,
          userId: SENDER_UUID,
          status: 'SUCCESS',
          amount: '125000.00',
          destinationUserId: RECIPIENT_UUID,
          workflow: 'IDLE',
          failureCode: null,
          failureReason: null,
          holdExpiresAt: null,
          createdAt: new Date(now).toISOString(),
          updatedAt: new Date(now + 5000).toISOString(),
        }),
      },
    }
  )

  assert.equal(confirmed?.status, 'SUCCESS')
  assert.deepEqual(headersSeen, [oneTimeSecretValue])

  // Calling submitPaymentConfirmation a 2nd time with the same requestId MUST be rejected locally (0 network calls)
  const callsBeforeReplay = confirmNetworkCalls
  const duplicateSubmit = await submitPaymentConfirmation(
    SENDER_UUID,
    freshRequestId,
    oneTimeSecretValue,
    {
      now,
      deps: {
        getOwnerId: () => SENDER_UUID,
        confirmPayment: async () => {
          confirmNetworkCalls += 1
          return { status: 'SUCCESS' }
        },
      },
    }
  )
  assert.equal(duplicateSubmit, null)
  assert.equal(confirmNetworkCalls, callsBeforeReplay, 'replayed requestId must not hit network')

  // Verify token string does NOT appear anywhere in serialized store snapshot
  const serializedState = JSON.stringify(getPaymentFlowSnapshot(SENDER_UUID))
  assert.equal(
    serializedState.includes(oneTimeSecretValue),
    false,
    'one-time auth token must never be stored in state or snapshot'
  )

  // Verify K05 error code descriptions prioritize code and render clean Vietnamese
  assert.match(
    describePaymentError(
      new ApiError(401, 'INVALID_PIN', 'Wrong PIN', undefined, { remainingAttempts: 2 })
    ),
    /còn 2 lần thử/
  )
  assert.match(
    describePaymentError(
      new ApiError(423, 'PIN_LOCKED', 'Locked', undefined, { remainingSeconds: 300 })
    ),
    /5 phút/
  )
  assert.match(
    describePaymentError(new ApiError(400, 'PIN_NOT_SETUP', 'PIN not configured')),
    /chưa thiết lập mã PIN/
  )
})

// ============================================================================
// 3. T14 — Indeterminate Confirm, Polling Backoff, TXN_TOKEN_REUSED & Terminal Priority
// ============================================================================

test('3. T14 UNKNOWN & Polling: polls GET /payments/:id on timeout / 503 PAYMENT_PROCESSING / 409 TXN_TOKEN_REUSED, locks new transfer on budget exhaustion, resolves via checkActivePaymentStatus, and keeps terminal confirm if sync GET fails', async () => {
  // Helper to move directly into 'awaiting-pin'
  async function setupHeldPayment(currentClock: () => number) {
    clearPaymentFlowCache()
    await prepareValidQuoteForCheckout({ now: currentClock(), amount: '275000' })
    const res = await submitP2pCheckout(SENDER_UUID, {
      now: currentClock(),
      deps: {
        getOwnerId: () => SENDER_UUID,
        now: currentClock,
        refreshWalletData: async () => {},
        checkoutP2p: async () => ({
          id: PAYMENT_ID_1,
          status: 'PENDING',
          amount: '275000.00',
          holdExpiresAt: new Date(currentClock() + 300_000).toISOString(),
          replayed: false,
        }),
      },
    })
    assert.ok(res?.pinRequest)
    return res.pinRequest
  }

  // 3A. confirm returns 503 PAYMENT_PROCESSING -> polls GET (PROCESSING -> SUCCESS) without re-checkout or token resend
  let simulatedNow = Date.parse('2026-12-01T10:00:00.000Z')
  const pinReqA = await setupHeldPayment(() => simulatedNow)

  let confirmCallsA = 0
  let getByIdCallsA = 0
  const sleepIntervalsA: number[] = []

  const resolvedFrom503 = await submitPaymentConfirmation(
    SENDER_UUID,
    pinReqA.requestId,
    'single-use-header-a',
    {
      now: simulatedNow,
      pollBudgetMs: 20_000,
      deps: {
        getOwnerId: () => SENDER_UUID,
        now: () => simulatedNow,
        sleep: async (ms) => {
          sleepIntervalsA.push(ms)
          simulatedNow += ms
        },
        refreshWalletData: async () => {},
        confirmPayment: async () => {
          confirmCallsA += 1
          throw new ApiError(503, 'PAYMENT_PROCESSING', 'Reconciling capture')
        },
        getPaymentById: async () => {
          getByIdCallsA += 1
          const status = getByIdCallsA < 3 ? 'PROCESSING' : 'SUCCESS'
          return {
            id: PAYMENT_ID_1,
            userId: SENDER_UUID,
            status,
            amount: '275000.00',
            destinationUserId: RECIPIENT_UUID,
            workflow: status === 'PROCESSING' ? 'CAPTURE_CALLING' : 'IDLE',
            failureCode: null,
            failureReason: null,
            holdExpiresAt: null,
            createdAt: '2026-12-01T10:00:00.000Z',
            updatedAt: '2026-12-01T10:00:03.000Z',
          }
        },
      },
    }
  )

  assert.equal(confirmCallsA, 1, 'must never resend confirm token')
  assert.equal(getByIdCallsA, 3)
  assert.deepEqual(sleepIntervalsA, [500, 1000])
  assert.equal(resolvedFrom503?.status, 'SUCCESS')
  assert.equal(getPaymentFlowSnapshot(SENDER_UUID).execution.phase, 'completed')

  // 3B. confirm returns 409 TXN_TOKEN_REUSED -> queries GET /payments/:id rather than immediately failing
  simulatedNow = Date.parse('2026-12-01T10:05:00.000Z')
  const pinReqB = await setupHeldPayment(() => simulatedNow)
  const resolvedFromReused = await submitPaymentConfirmation(
    SENDER_UUID,
    pinReqB.requestId,
    'single-use-header-b',
    {
      now: simulatedNow,
      deps: {
        getOwnerId: () => SENDER_UUID,
        now: () => simulatedNow,
        sleep: async (ms) => {
          simulatedNow += ms
        },
        refreshWalletData: async () => {},
        confirmPayment: async () => {
          throw new ApiError(409, 'TXN_TOKEN_REUSED', 'Token jti already consumed')
        },
        getPaymentById: async () => ({
          id: PAYMENT_ID_1,
          userId: SENDER_UUID,
          status: 'SUCCESS',
          amount: '275000.00',
          destinationUserId: RECIPIENT_UUID,
          workflow: 'IDLE',
          failureCode: null,
          failureReason: null,
          holdExpiresAt: null,
          createdAt: '2026-12-01T10:05:00.000Z',
          updatedAt: '2026-12-01T10:05:02.000Z',
        }),
      },
    }
  )
  assert.equal(resolvedFromReused?.status, 'SUCCESS')
  assert.equal(getPaymentFlowSnapshot(SENDER_UUID).execution.phase, 'completed')

  // 3C. Confirm timeout + polling budget exhausted -> phase 'unknown', blocks resetPaymentFlowForNewTransfer,
  //     then manual checkActivePaymentStatus ("Kiểm tra lại trạng thái") resolves to SUCCESS
  simulatedNow = Date.parse('2026-12-01T10:10:00.000Z')
  const pinReqC = await setupHeldPayment(() => simulatedNow)
  const sleepIntervalsC: number[] = []

  await submitPaymentConfirmation(SENDER_UUID, pinReqC.requestId, 'single-use-header-c', {
    now: simulatedNow,
    pollBudgetMs: 7_500,
    deps: {
      getOwnerId: () => SENDER_UUID,
      now: () => simulatedNow,
      sleep: async (ms) => {
        sleepIntervalsC.push(ms)
        simulatedNow += ms
      },
      confirmPayment: async () => {
        throw new ApiError(408, 'TIMEOUT', 'Gateway timeout', { isTimeout: true })
      },
      getPaymentById: async () => ({
        id: PAYMENT_ID_1,
        userId: SENDER_UUID,
        status: 'PROCESSING',
        amount: '275000.00',
        destinationUserId: RECIPIENT_UUID,
        workflow: 'CAPTURE_CALLING',
        failureCode: null,
        failureReason: null,
        holdExpiresAt: null,
        createdAt: '2026-12-01T10:10:00.000Z',
        updatedAt: '2026-12-01T10:10:05.000Z',
      }),
    },
  })

  // Verify backoff sequence 500 -> 1000 -> 2000 -> 4000 (sum = 7500ms)
  assert.deepEqual(sleepIntervalsC, [500, 1000, 2000, 4000])
  const unknownSnap = getPaymentFlowSnapshot(SENDER_UUID)
  assert.equal(unknownSnap.execution.phase, 'unknown')
  assert.equal(
    resetPaymentFlowForNewTransfer(SENDER_UUID),
    false,
    'must prevent creating a new payment while active payment is unknown'
  )

  const unknownReceiptVm = computePaymentReceiptViewModel(unknownSnap)
  assert.equal(unknownReceiptVm.category, 'unknown')
  assert.equal(unknownReceiptVm.canCheckStatus, true)
  assert.equal(unknownReceiptVm.canStartNewTransfer, false)

  // Manual "Kiểm tra lại trạng thái" resolves to SUCCESS and unlocks new transfer
  const manuallyChecked = await checkActivePaymentStatus(SENDER_UUID, {
    now: simulatedNow,
    deps: {
      getOwnerId: () => SENDER_UUID,
      now: () => simulatedNow,
      refreshWalletData: async () => {},
      getPaymentById: async () => ({
        id: PAYMENT_ID_1,
        userId: SENDER_UUID,
        status: 'SUCCESS',
        amount: '275000.00',
        destinationUserId: RECIPIENT_UUID,
        workflow: 'IDLE',
        failureCode: null,
        failureReason: null,
        holdExpiresAt: null,
        createdAt: '2026-12-01T10:10:00.000Z',
        updatedAt: '2026-12-01T10:10:25.000Z',
      }),
    },
  })
  assert.equal(manuallyChecked?.status, 'SUCCESS')
  assert.equal(getPaymentFlowSnapshot(SENDER_UUID).execution.phase, 'completed')
  assert.equal(resetPaymentFlowForNewTransfer(SENDER_UUID), true)

  // 3D. Confirm returns terminal SUCCESS, follow-up sync GET fails -> MUST keep SUCCESS (never downgrade to unknown)
  simulatedNow = Date.parse('2026-12-01T10:20:00.000Z')
  const pinReqD = await setupHeldPayment(() => simulatedNow)
  const keptTerminal = await submitPaymentConfirmation(
    SENDER_UUID,
    pinReqD.requestId,
    'single-use-header-d',
    {
      now: simulatedNow,
      deps: {
        getOwnerId: () => SENDER_UUID,
        now: () => simulatedNow,
        refreshWalletData: async () => {},
        confirmPayment: async () => ({ status: 'SUCCESS' }),
        getPaymentById: async () => {
          throw new ApiError(503, 'NETWORK_ERROR', 'Sync GET failed', { isNetwork: true })
        },
      },
    }
  )

  assert.equal(keptTerminal?.status, 'SUCCESS')
  const keptSnap = getPaymentFlowSnapshot(SENDER_UUID)
  assert.equal(keptSnap.execution.phase, 'completed')
  assert.equal(computePaymentReceiptViewModel(keptSnap).category, 'success')
})

// ============================================================================
// 4. T14 — All 9 PaymentStatus Values (C12), Real Receipt & Wallet Refresh Resilience
// ============================================================================

test('4. T14 Statuses, Real Receipt & Wallet Refresh: renders distinct Vietnamese receipts for all 9 PaymentStatus values + unknown fallback, eliminates 60.000/DEMO-P2P-001, formats +07:00 time, and refreshes wallet/ledger safely', async () => {
  // Verify exact 9 statuses from payment-service schema
  assert.deepEqual(ALL_PAYMENT_STATUSES, [
    'PENDING',
    'PROCESSING',
    'SUCCESS',
    'FAILED',
    'REFUNDED',
    'REFUNDING',
    'REFUND_FAILED',
    'CANCELLED',
    'EXPIRED',
  ])

  // Unrecognized status string must never throw in parser or classifier -> 'unknown'
  const unknownCheckout = parseP2pCheckoutDto({
    id: PAYMENT_ID_1,
    status: 'SOMETHING_NEW',
    holdExpiresAt: null,
    replayed: false,
  })
  assert.equal(classifyPaymentStatus(unknownCheckout.status), 'unknown')
  assert.equal(isTerminalPaymentStatus('SOMETHING_NEW'), false)

  const unknownRecord = parsePaymentRecordDto({
    id: PAYMENT_ID_1,
    userId: SENDER_UUID,
    status: 'SOMETHING_NEW',
    amount: '275000.00',
    destinationUserId: RECIPIENT_UUID,
    failureCode: null,
    failureReason: null,
    holdExpiresAt: null,
    createdAt: '2026-12-01T08:30:00.000Z',
    updatedAt: '2026-12-01T08:31:00.000Z',
  })
  assert.equal(unknownRecord.amount, '275000')

  // Fixed +07:00 Vietnam timestamp formatting via UTC getters
  assert.equal(formatPaymentVietnamTime('2026-12-01T08:30:00.000Z'), '15:30 · 01/12/2026')
  assert.equal(formatPaymentVietnamTime('2026-12-01T18:45:00.000Z'), '01:45 · 02/12/2026')

  // End-to-end execution with real amount 275.000 ₫ + fee 2.000 ₫ + throwing refreshWalletData
  clearPaymentFlowCache()
  const now = Date.parse('2026-12-01T08:30:00.000Z')
  await prepareValidQuoteForCheckout({
    now,
    amount: '275000',
    fee: '2000.00',
    recipientMaskedName: 'PHẠM Q. H.',
    note: 'Tiền sách chuyên ngành',
  })

  const refreshCalls: Array<{ ownerId: string; scope: { wallet: boolean; ledger: boolean } }> = []
  const holdOut = await submitP2pCheckout(SENDER_UUID, {
    now,
    deps: {
      getOwnerId: () => SENDER_UUID,
      now: () => now,
      refreshWalletData: async (ownerId, scope) => {
        refreshCalls.push({ ownerId, scope })
        throw new Error('Simulated wallet refresh failure on hold')
      },
      checkoutP2p: async () => ({
        id: PAYMENT_ID_1,
        status: 'PENDING',
        amount: '275000.00',
        holdExpiresAt: new Date(now + 300_000).toISOString(),
        replayed: false,
      }),
    },
  })
  assert.ok(holdOut?.pinRequest)
  assert.deepEqual(refreshCalls, [
    { ownerId: SENDER_UUID, scope: { wallet: true, ledger: false } },
  ])

  await submitPaymentConfirmation(SENDER_UUID, holdOut.pinRequest.requestId, 'tok-275k', {
    now,
    deps: {
      getOwnerId: () => SENDER_UUID,
      now: () => now,
      refreshWalletData: async (ownerId, scope) => {
        refreshCalls.push({ ownerId, scope })
        throw new Error('Simulated wallet/ledger refresh failure on confirm')
      },
      confirmPayment: async () => ({ status: 'SUCCESS' }),
      getPaymentById: async () => ({
        id: PAYMENT_ID_1,
        userId: SENDER_UUID,
        status: 'SUCCESS',
        amount: '275000.00',
        destinationUserId: RECIPIENT_UUID,
        workflow: 'IDLE',
        failureCode: null,
        failureReason: null,
        holdExpiresAt: null,
        createdAt: '2026-12-01T08:30:00.000Z',
        updatedAt: '2026-12-01T08:30:05.000Z',
      }),
    },
  })

  assert.deepEqual(refreshCalls, [
    { ownerId: SENDER_UUID, scope: { wallet: true, ledger: false } },
    { ownerId: SENDER_UUID, scope: { wallet: true, ledger: true } },
  ])

  const baseSnap = getPaymentFlowSnapshot(SENDER_UUID)
  const successReceipt = computePaymentReceiptViewModel(baseSnap)
  assert.equal(successReceipt.hasReceipt, true)
  assert.equal(successReceipt.paymentId, PAYMENT_ID_1)
  assert.equal(successReceipt.category, 'success')
  assert.equal(successReceipt.recipientMaskedName, 'PHẠM Q. H.')
  assert.equal(successReceipt.timeLabel, '15:30 · 01/12/2026')
  assert.match(successReceipt.amountHeadline, /277\.000\s*₫/)

  const serializedSuccess = JSON.stringify(successReceipt)
  assert.match(serializedSuccess, /275\.000\s*₫/)
  assert.equal(serializedSuccess.includes('60.000'), false, 'must not contain hardcoded 60.000')
  assert.equal(
    serializedSuccess.includes('DEMO-P2P-001'),
    false,
    'must not contain hardcoded DEMO-P2P-001'
  )

  // Verify every single status in ALL_PAYMENT_STATUSES + "SOMETHING_NEW"
  const badgeByStatus = new Map<string, string>()
  for (const status of [...ALL_PAYMENT_STATUSES, 'SOMETHING_NEW']) {
    const syntheticSnap = {
      ...baseSnap,
      execution: {
        ...baseSnap.execution,
        phase: status === 'SOMETHING_NEW' ? ('unknown' as const) : ('completed' as const),
        record: {
          ...baseSnap.execution.record!,
          status,
        },
      },
    }
    const vm = computePaymentReceiptViewModel(syntheticSnap)
    badgeByStatus.set(status, vm.badgeLabel)

    if (status === 'SUCCESS') {
      assert.equal(vm.category, 'success')
      assert.equal(vm.canStartNewTransfer, true)
      assert.equal(vm.canCheckStatus, false)
    } else if (status === 'PENDING' || status === 'PROCESSING' || status === 'REFUNDING') {
      assert.equal(vm.category, 'processing', `${status} must be classified as processing`)
      assert.equal(vm.canStartNewTransfer, false)
      assert.equal(vm.canCheckStatus, true)
    } else if (status === 'SOMETHING_NEW') {
      assert.equal(vm.category, 'unknown')
      assert.equal(vm.canStartNewTransfer, false)
      assert.equal(vm.canCheckStatus, true)
    } else {
      assert.equal(vm.category, 'closed', `${status} must be classified as closed`)
      assert.equal(vm.canStartNewTransfer, true)
      assert.equal(vm.canCheckStatus, false)
    }
  }

  // REFUNDING, REFUNDED, and REFUND_FAILED must each have distinct Vietnamese badges
  assert.notEqual(badgeByStatus.get('REFUNDING'), badgeByStatus.get('REFUNDED'))
  assert.notEqual(badgeByStatus.get('REFUNDED'), badgeByStatus.get('REFUND_FAILED'))
  assert.notEqual(badgeByStatus.get('REFUNDING'), badgeByStatus.get('FAILED'))
})

// ============================================================================
// 5. C05/C06 — Session Isolation & Immediate Abort of Active Confirm / Polling
// ============================================================================

test('5. Session Isolation (C06): switching ownerId or calling clearPaymentFlowCache() mid-polling aborts AbortController, stops polling, and prevents cross-account state leakage', async () => {
  clearPaymentFlowCache()
  let now = Date.parse('2026-12-01T11:00:00.000Z')
  await prepareValidQuoteForCheckout({ now, ownerId: SENDER_UUID, amount: '310000' })

  const hold = await submitP2pCheckout(SENDER_UUID, {
    now,
    deps: {
      getOwnerId: () => SENDER_UUID,
      now: () => now,
      refreshWalletData: async () => {},
      checkoutP2p: async () => ({
        id: PAYMENT_ID_1,
        status: 'PENDING',
        amount: '310000.00',
        holdExpiresAt: new Date(now + 300_000).toISOString(),
        replayed: false,
      }),
    },
  })
  assert.ok(hold?.pinRequest)

  let pollCount = 0
  let capturedAbortSignal: AbortSignal | undefined
  const sleepStarted = createDeferred<void>()
  const releaseSleep = createDeferred<void>()

  const confirmPromise = submitPaymentConfirmation(
    SENDER_UUID,
    hold.pinRequest.requestId,
    'tok-session-abort',
    {
      now,
      pollBudgetMs: 20_000,
      deps: {
        getOwnerId: () => SENDER_UUID,
        now: () => now,
        confirmPayment: async () => {
          throw new ApiError(503, 'PAYMENT_PROCESSING', 'Still processing')
        },
        getPaymentById: async (_id, sig) => {
          pollCount += 1
          capturedAbortSignal = sig
          return {
            id: PAYMENT_ID_1,
            userId: SENDER_UUID,
            status: 'PROCESSING',
            amount: '310000.00',
            destinationUserId: RECIPIENT_UUID,
            workflow: 'CAPTURE_CALLING',
            failureCode: null,
            failureReason: null,
            holdExpiresAt: null,
            createdAt: '2026-12-01T11:00:00.000Z',
            updatedAt: '2026-12-01T11:00:01.000Z',
          }
        },
        sleep: async (_ms, sig) => {
          capturedAbortSignal = sig
          sleepStarted.resolve()
          await releaseSleep.promise
          now += 500
        },
      },
    }
  )

  await sleepStarted.promise
  assert.equal(pollCount, 1)

  // Switch active user to OTHER_USER_UUID -> immediately evicts SENDER_UUID and aborts polling!
  const newUserSnap = getPaymentFlowSnapshot(OTHER_USER_UUID)
  assert.equal(hasPaymentFlowInRam(SENDER_UUID), false)
  assert.equal(capturedAbortSignal?.aborted, true, 'AbortController must be aborted on owner switch')
  assert.equal(newUserSnap.execution.paymentId, null)
  assert.equal(newUserSnap.execution.record, null)

  releaseSleep.resolve()
  const abortedResult = await confirmPromise
  assert.equal(abortedResult, null)
  assert.equal(pollCount, 1, 'polling loop must stop immediately without firing a 2nd GET')
  assert.equal(hasPaymentFlowInRam(SENDER_UUID), false, 'late completion must not recreate old owner state')
  assert.equal(getPaymentFlowSnapshot(OTHER_USER_UUID).execution.paymentId, null)

  // Also verify clearPaymentFlowCache() aborts an in-flight checkout and discards late response
  clearPaymentFlowCache()
  await prepareValidQuoteForCheckout({ now, ownerId: OTHER_USER_UUID, amount: '95000' })
  const lateCheckout = createDeferred<unknown>()
  let checkoutSignal: AbortSignal | undefined

  const inFlightCheckout = submitP2pCheckout(OTHER_USER_UUID, {
    now,
    deps: {
      getOwnerId: () => OTHER_USER_UUID,
      now: () => now,
      checkoutP2p: async (_p, _k, sig) => {
        checkoutSignal = sig
        return lateCheckout.promise
      },
    },
  })

  clearPaymentFlowCache()
  assert.equal(checkoutSignal?.aborted, true)
  lateCheckout.resolve({
    id: PAYMENT_ID_2,
    status: 'PENDING',
    amount: '95000.00',
    holdExpiresAt: null,
    replayed: false,
  })
  assert.equal(await inFlightCheckout, null)
  assert.equal(hasPaymentFlowInRam(OTHER_USER_UUID), false)
})

// ============================================================================
// 6. Static Code, Money Safety & Privacy Audit on apps/mobile/src/features/payment/*.{ts,tsx}
// ============================================================================

test('6. Static Audit: payment/*.{ts,tsx} obeys money BigInt rules, CSPRNG UUIDs, dynamic imports in pure modules, zero console.*, zero custom 6-digit PIN input, and zero stored transactionToken', () => {
  const currentDir = path.dirname(fileURLToPath(import.meta.url))
  const paymentDir = path.resolve(currentDir, '../apps/mobile/src/features/payment')
  const allFiles = fs
    .readdirSync(paymentDir)
    .filter((f) => f.endsWith('.ts') || f.endsWith('.tsx'))

  assert.ok(allFiles.length >= 8)

  const pureLogicFiles = ['payment.schema.ts', 'payment.adapter.ts', 'payment.query.ts']
  for (const filename of pureLogicFiles) {
    const content = fs.readFileSync(path.join(paymentDir, filename), 'utf8')
    assert.equal(
      /^\s*import\s+.*from\s+['"][^'"]*(?:lib\/api|sessionStore)['"]/m.test(content),
      false,
      `${filename} must not statically import lib/api or sessionStore`
    )
  }

  for (const filename of allFiles) {
    const content = fs.readFileSync(path.join(paymentDir, filename), 'utf8')

    // 1. Forbidden floating-point / Number casts
    assert.equal(
      /\b(?:Number|parseFloat|parseInt)\s*\(/.test(content),
      false,
      `${filename} must not call Number(), parseFloat(), or parseInt()`
    )
    assert.equal(
      /\.toFixed\s*\(/.test(content),
      false,
      `${filename} must not call .toFixed()`
    )

    // 2. Forbidden Math.random()
    assert.equal(
      /\bMath\.random\s*\(/.test(content),
      false,
      `${filename} must not use Math.random()`
    )

    // 3. Forbidden console.* logging
    assert.equal(
      /\bconsole\.(?:log|info|warn|error|debug)\s*\(/.test(content),
      false,
      `${filename} must not log via console.*`
    )

    // 4. Forbidden custom 6-digit PIN input inside payment feature
    assert.equal(
      /maxLength\s*=\s*\{\s*6\s*\}/.test(content),
      false,
      `${filename} must not render a custom 6-digit PIN input`
    )

    // 5. Forbidden variable / property / Set storing transactionToken (callback parameter type in types.ts is allowed)
    assert.equal(
      /(?:let|const|var|readonly)\s+\w*transactionToken\b/i.test(content),
      false,
      `${filename} must not declare a variable/field storing transactionToken`
    )
    assert.equal(
      /new\s+Set[^;]*transactionToken/i.test(content),
      false,
      `${filename} must not store transactionToken in a Set`
    )
  }
})
