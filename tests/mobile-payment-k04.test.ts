import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ApiError } from '@finvault/api-client'
import {
  MAX_TRANSFER_NOTE_LENGTH,
  PaymentContractError,
  parseP2pQuoteDto,
  parseRecipientLookupDto,
  validateRecipientQuery,
  validateTransferAmountInput,
  validateTransferNote,
} from '../apps/mobile/src/features/payment/payment.schema'
import {
  adaptP2pQuote,
  buildP2pQuoteHandoff,
  computeQuoteReviewViewModel,
  computeTransferEntryViewModel,
  describePaymentError,
  getQuoteRemainingSeconds,
  parseRetryAfterMs,
  QUOTE_FALLBACK_TTL_MS,
} from '../apps/mobile/src/features/payment/payment.adapter'
import {
  clearPaymentFlowCache,
  getActiveP2pQuoteHandoff,
  getPaymentFlowSnapshot,
  hasPaymentFlowInRam,
  performP2pQuote,
  performRecipientLookup,
  refreshQuoteIfExpired,
  setPaymentAvailableBalance,
  subscribePaymentFlow,
  updateTransferDraft,
} from '../apps/mobile/src/features/payment/payment.query'
import type { PaymentFlowSnapshot } from '../apps/mobile/src/features/payment/types'

const SENDER_UUID = '11111111-1111-4111-8111-111111111111'
const RECIPIENT_UUID = '22222222-2222-4222-8222-222222222222'
const OTHER_USER_UUID = '33333333-3333-4333-8333-333333333333'

function createDeferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

// ============================================================================
// 1. Input Validation, Lookup Contract (C06), Self-Transfer & 429 Cooldown
// ============================================================================

test('1. Lookup & Input (C06): rejects invalid/partial q without network calls, preserves exact phone/email, blocks self-transfer, and enforces 429 cooldown', async () => {
  clearPaymentFlowCache()
  let lookupNetworkCalls = 0
  const baseNow = Date.parse('2026-12-01T08:00:00.000Z')

  const deps = {
    getOwnerId: () => SENDER_UUID,
    now: () => baseNow,
    lookupUser: async (q: string) => {
      lookupNetworkCalls += 1
      return {
        authUserId: RECIPIENT_UUID,
        maskedName: `Người nhận (${q})`,
      }
    },
  }

  // Empty, partial email, and malformed phone must fail locally with 0 network calls
  for (const invalidQuery of ['', '   ', 'partial@', '@domain.vn', '12', 'abc123456']) {
    assert.equal(validateRecipientQuery(invalidQuery).valid, false)
    updateTransferDraft(SENDER_UUID, { recipientQuery: invalidQuery })
    const res = await performRecipientLookup(SENDER_UUID, { deps, now: baseNow })
    assert.equal(res, null)
  }
  assert.equal(lookupNetworkCalls, 0, 'invalid queries must never waste rate-limit slots')

  // Valid phone numbers & email preserve exact trimmed spelling
  const queriesSeen: string[] = []
  const captureDeps = {
    getOwnerId: () => SENDER_UUID,
    now: () => baseNow,
    lookupUser: async (q: string) => {
      queriesSeen.push(q)
      return { authUserId: RECIPIENT_UUID, maskedName: 'TRẦN V. B.' }
    },
  }

  for (const validQuery of [' 0901234567 ', '+84901234567', 'receiver@finvault.local']) {
    updateTransferDraft(SENDER_UUID, { recipientQuery: validQuery })
    const verified = await performRecipientLookup(SENDER_UUID, { deps: captureDeps, now: baseNow })
    assert.equal(verified?.authUserId, RECIPIENT_UUID)
    assert.equal(verified?.maskedName, 'TRẦN V. B.')
  }
  assert.deepEqual(queriesSeen, ['0901234567', '+84901234567', 'receiver@finvault.local'])

  // Self-transfer blocked when lookup returns caller's own authUserId
  updateTransferDraft(SENDER_UUID, { recipientQuery: 'self@finvault.local' })
  const selfLookup = await performRecipientLookup(SENDER_UUID, {
    now: baseNow,
    deps: {
      getOwnerId: () => SENDER_UUID,
      lookupUser: async () => ({ authUserId: SENDER_UUID, maskedName: 'CHÍNH TÔI' }),
    },
  })
  assert.equal(selfLookup, null)
  assert.equal(
    getPaymentFlowSnapshot(SENDER_UUID).lookupError,
    'Không thể chuyển tiền cho chính mình.'
  )

  // Self-transfer also blocked if p2pQuote returns 400 SELF_TRANSFER_NOT_ALLOWED
  updateTransferDraft(SENDER_UUID, { recipientQuery: '0909999999', amount: '50000' })
  await performRecipientLookup(SENDER_UUID, { deps: captureDeps, now: baseNow })
  const selfQuote = await performP2pQuote(SENDER_UUID, {
    now: baseNow,
    deps: {
      getOwnerId: () => SENDER_UUID,
      requestQuote: async () => {
        throw new ApiError(400, 'SELF_TRANSFER_NOT_ALLOWED', 'Cannot self transfer')
      },
    },
  })
  assert.equal(selfQuote, null)
  assert.equal(
    getPaymentFlowSnapshot(SENDER_UUID).quoteError,
    'Không thể chuyển tiền cho chính mình.'
  )

  // 404 RECIPIENT_NOT_FOUND maps to clear Vietnamese
  updateTransferDraft(SENDER_UUID, { recipientQuery: 'missing@finvault.local' })
  await performRecipientLookup(SENDER_UUID, {
    now: baseNow,
    deps: {
      getOwnerId: () => SENDER_UUID,
      lookupUser: async () => {
        throw new ApiError(404, 'RECIPIENT_NOT_FOUND', 'Recipient not found')
      },
    },
  })
  assert.match(getPaymentFlowSnapshot(SENDER_UUID).lookupError, /Không tìm thấy người nhận hợp lệ/)

  // Retry-After parsing: seconds, HTTP-date, and 60s fallback
  assert.equal(parseRetryAfterMs('45', baseNow), 45_000)
  assert.equal(parseRetryAfterMs({ retryAfter: 30 }, baseNow), 30_000)
  assert.equal(parseRetryAfterMs('Tue, 01 Dec 2026 08:01:30 GMT', baseNow), 90_000)
  assert.equal(parseRetryAfterMs(undefined, baseNow), 60_000)

  // 429 cooldown blocks repeated calls on BOTH lookup and quote
  clearPaymentFlowCache()
  let rateLimitedLookupCalls = 0
  updateTransferDraft(SENDER_UUID, { recipientQuery: '0912345678' })
  await performRecipientLookup(SENDER_UUID, {
    now: baseNow,
    deps: {
      getOwnerId: () => SENDER_UUID,
      now: () => baseNow,
      lookupUser: async () => {
        rateLimitedLookupCalls += 1
        throw new ApiError(429, 'RATE_LIMIT_EXCEEDED', 'Too many requests', undefined, {
          retryAfter: '40',
        })
      },
    },
  })
  assert.equal(rateLimitedLookupCalls, 1)

  // Calling again at +15s is blocked without hitting network
  await performRecipientLookup(SENDER_UUID, {
    now: baseNow + 15_000,
    deps: {
      getOwnerId: () => SENDER_UUID,
      lookupUser: async () => {
        rateLimitedLookupCalls += 1
        return { authUserId: RECIPIENT_UUID, maskedName: 'NGUYỄN A.' }
      },
    },
  })
  assert.equal(rateLimitedLookupCalls, 1, 'blocked during lookup cooldown')

  // Quote 429 cooldown (default 60s fallback when Retry-After header is absent)
  clearPaymentFlowCache()
  updateTransferDraft(SENDER_UUID, { recipientQuery: '0912345678', amount: '100000' })
  await performRecipientLookup(SENDER_UUID, { deps: captureDeps, now: baseNow })

  let quote429Calls = 0
  const quote429Deps = {
    getOwnerId: () => SENDER_UUID,
    now: () => baseNow,
    requestQuote: async () => {
      quote429Calls += 1
      throw new ApiError(429, 'RATE_LIMIT_EXCEEDED', 'Too fast')
    },
  }
  await performP2pQuote(SENDER_UUID, { deps: quote429Deps, now: baseNow })
  await performP2pQuote(SENDER_UUID, { deps: quote429Deps, now: baseNow + 20_000 })
  assert.equal(quote429Calls, 1, 'blocked during quote 60s fallback cooldown')
})

// ============================================================================
// 2. VND Money Rules, Wire Fee Normalization, BigInt Math & Quote Validation (C07)
// ============================================================================

test('2. Money & Quote (C07): rejects 0/negative/letters/cents/overlength, handles > MAX_SAFE_INTEGER with BigInt, validates fee & note, and checks quote intent match', () => {
  // Invalid transfer amount inputs
  for (const badAmount of [
    '',
    '0',
    '000',
    '0.00',
    '-50000',
    '50abc',
    '50000.50',
    '100.05',
    '1000000000000000000', // 19 digits > 18-digit Decimal(20, 2) cap
  ]) {
    assert.equal(
      validateTransferAmountInput(badAmount).valid,
      false,
      `expected ${badAmount} to be rejected`
    )
  }

  // Valid transfer amounts including thousand-grouped dots and > Number.MAX_SAFE_INTEGER (16-18 digits)
  assert.deepEqual(validateTransferAmountInput('50.000'), { valid: true, normalized: '50000' })
  const hugeAmount = '9007199254740995' // > Number.MAX_SAFE_INTEGER (9007199254740991)
  assert.deepEqual(validateTransferAmountInput(hugeAmount), {
    valid: true,
    normalized: hugeAmount,
  })

  // Wire fee normalization: fee: 0 (number) and fee: "0.00" (string) -> "0"
  const dtoNumFee = parseP2pQuoteDto({
    destinationUserId: RECIPIENT_UUID,
    amount: `${hugeAmount}.00`,
    fee: 0,
    expiresAt: '2026-12-01T08:01:00.000Z',
  })
  assert.equal(dtoNumFee.fee, '0')
  assert.equal(dtoNumFee.amount, hugeAmount)

  const dtoStrFee = parseP2pQuoteDto({
    destinationUserId: RECIPIENT_UUID,
    amount: hugeAmount,
    fee: '0.00',
    expiresAt: '2026-12-01T08:01:00.000Z',
  })
  assert.equal(dtoStrFee.fee, '0')

  // Reject negative, fractional, or unsafe numeric fee
  for (const invalidFee of [-1, 1.5, 9007199254740992, '-10', '10.25']) {
    assert.throws(
      () =>
        parseP2pQuoteDto({
          destinationUserId: RECIPIENT_UUID,
          amount: '50000',
          fee: invalidFee,
          expiresAt: '2026-12-01T08:01:00.000Z',
        }),
      PaymentContractError
    )
  }

  // BigInt totalDebit calculation exceeding MAX_SAFE_INTEGER without precision loss
  const dtoWithFee = parseP2pQuoteDto({
    destinationUserId: RECIPIENT_UUID,
    amount: hugeAmount,
    fee: '2500.00',
    expiresAt: '2026-12-01T08:01:00.000Z',
  })
  const adapted = adaptP2pQuote(
    dtoWithFee,
    RECIPIENT_UUID,
    hugeAmount,
    Date.parse('2026-12-01T08:00:00.000Z')
  )
  assert.equal(adapted.totalDebit, '9007199254743495')

  // Reject quote mismatching destinationUserId or amount
  assert.throws(
    () => adaptP2pQuote(dtoWithFee, OTHER_USER_UUID, hugeAmount, Date.parse('2026-12-01T08:00:00.000Z')),
    (err: unknown) => err instanceof PaymentContractError && err.code === 'QUOTE_RECIPIENT_MISMATCH'
  )
  assert.throws(
    () => adaptP2pQuote(dtoWithFee, RECIPIENT_UUID, '50000', Date.parse('2026-12-01T08:00:00.000Z')),
    (err: unknown) => err instanceof PaymentContractError && err.code === 'QUOTE_AMOUNT_MISMATCH'
  )

  // Note length <= 255 accepted, > 255 rejected
  assert.equal(validateTransferNote('a'.repeat(MAX_TRANSFER_NOTE_LENGTH)).valid, true)
  assert.equal(validateTransferNote('a'.repeat(MAX_TRANSFER_NOTE_LENGTH + 1)).valid, false)

  // Recipient DTO validation requires UUID
  assert.throws(
    () => parseRecipientLookupDto({ authUserId: 'not-a-uuid', maskedName: 'NGUYỄN A.' }),
    PaymentContractError
  )
})

// ============================================================================
// 3. Expiration Lifecycle, Re-quote & Device Clock Skew Handling
// ============================================================================

test('3. Expiration & Clock Skew: transitions valid -> expired -> refreshed, and uses QUOTE_FALLBACK_TTL_MS on fast or slow device clocks', async () => {
  clearPaymentFlowCache()
  const t0 = Date.parse('2026-12-01T09:00:00.000Z')

  updateTransferDraft(SENDER_UUID, {
    recipientQuery: '0901112222',
    amount: '100000',
    note: 'Thanh toán sách',
  })

  await performRecipientLookup(SENDER_UUID, {
    now: t0,
    deps: {
      getOwnerId: () => SENDER_UUID,
      lookupUser: async () => ({ authUserId: RECIPIENT_UUID, maskedName: 'LÊ THỊ H.' }),
    },
  })

  let quoteRound = 0
  const quoteDeps = {
    getOwnerId: () => SENDER_UUID,
    requestQuote: async (payload: { destinationUserId: string; amount: string }) => {
      quoteRound += 1
      const exp =
        quoteRound === 1
          ? new Date(t0 + 60_000).toISOString()
          : new Date(t0 + 130_000).toISOString()
      return {
        destinationUserId: payload.destinationUserId,
        amount: payload.amount,
        fee: 0,
        expiresAt: exp,
      }
    },
  }

  await performP2pQuote(SENDER_UUID, { deps: quoteDeps, now: t0 })

  // Valid at t0 + 25s
  const vmValid = computeQuoteReviewViewModel(getPaymentFlowSnapshot(SENDER_UUID), t0 + 25_000, true)
  assert.equal(vmValid.state, 'valid')
  assert.equal(vmValid.remainingSeconds, 35)
  assert.ok(vmValid.handoff !== null)

  // Expired at t0 + 60s
  assert.equal(getActiveP2pQuoteHandoff(SENDER_UUID, t0 + 60_000), null)
  const vmExpired = computeQuoteReviewViewModel(getPaymentFlowSnapshot(SENDER_UUID), t0 + 60_000, true)
  assert.equal(vmExpired.state, 'expired')
  assert.equal(vmExpired.canSubmitQuote, false)
  assert.equal(vmExpired.handoff, null)

  // Refreshing quote ("Lấy lại báo giá") restores valid state
  await refreshQuoteIfExpired(SENDER_UUID, { deps: quoteDeps, now: t0 + 70_000, force: true })
  const vmRestored = computeQuoteReviewViewModel(getPaymentFlowSnapshot(SENDER_UUID), t0 + 80_000, true)
  assert.equal(vmRestored.state, 'valid')
  assert.equal(vmRestored.remainingSeconds, 50)

  // Clock skew 1: device clock is 3 minutes AHEAD of server (expiresAt <= receivedAt)
  const fastDeviceReceivedAt = Date.parse('2026-12-01T09:03:00.000Z')
  const serverNormalDto = parseP2pQuoteDto({
    destinationUserId: RECIPIENT_UUID,
    amount: '100000',
    fee: 0,
    expiresAt: '2026-12-01T09:01:00.000Z',
  })
  const fastSkewQuote = adaptP2pQuote(serverNormalDto, RECIPIENT_UUID, '100000', fastDeviceReceivedAt)
  assert.equal(fastSkewQuote.clockSkewAdjusted, true)
  assert.equal(fastSkewQuote.deadline, fastDeviceReceivedAt + QUOTE_FALLBACK_TTL_MS)
  assert.equal(getQuoteRemainingSeconds(fastSkewQuote, fastDeviceReceivedAt + 10_000), 50)

  // Clock skew 2: device clock is 10 minutes BEHIND server (expiresAt - receivedAt > 5 minutes)
  const slowDeviceReceivedAt = Date.parse('2026-12-01T08:50:00.000Z')
  const slowSkewQuote = adaptP2pQuote(serverNormalDto, RECIPIENT_UUID, '100000', slowDeviceReceivedAt)
  assert.equal(slowSkewQuote.clockSkewAdjusted, true)
  assert.equal(slowSkewQuote.deadline, slowDeviceReceivedAt + QUOTE_FALLBACK_TTL_MS)
})

// ============================================================================
// 4. Draft Invalidation, Note Preservation, Race Guards & Double-Tap Dedupe
// ============================================================================

test('4. Invalidation & Races: changing amount/recipient invalidates quote, changing note keeps quote, stale races are discarded, and double-tap sends 1 request', async () => {
  clearPaymentFlowCache()
  const now = Date.parse('2026-12-01T10:00:00.000Z')

  updateTransferDraft(SENDER_UUID, {
    recipientQuery: '0988776655',
    amount: '150000',
    note: 'Ghi chú ban đầu',
  })
  await performRecipientLookup(SENDER_UUID, {
    now,
    deps: {
      getOwnerId: () => SENDER_UUID,
      lookupUser: async () => ({ authUserId: RECIPIENT_UUID, maskedName: 'PHẠM V. D.' }),
    },
  })

  // Double-tap "Lấy báo giá" while in-flight -> only ONE request sent
  let quoteCalls = 0
  const sharedQuoteDeferred = createDeferred<unknown>()
  const dedupeDeps = {
    getOwnerId: () => SENDER_UUID,
    requestQuote: () => {
      quoteCalls += 1
      return sharedQuoteDeferred.promise
    },
  }

  const p1 = performP2pQuote(SENDER_UUID, { deps: dedupeDeps, now })
  const p2 = performP2pQuote(SENDER_UUID, { deps: dedupeDeps, now })
  sharedQuoteDeferred.resolve({
    destinationUserId: RECIPIENT_UUID,
    amount: '150000',
    fee: 0,
    expiresAt: new Date(now + 60_000).toISOString(),
  })
  await Promise.all([p1, p2])
  assert.equal(quoteCalls, 1, 'rapid double-tap must send exactly 1 quote request')

  // Changing note does NOT invalidate active quote and handoff carries updated note
  updateTransferDraft(SENDER_UUID, { note: 'Ghi chú đã cập nhật mới' })
  const handoffAfterNoteEdit = getActiveP2pQuoteHandoff(SENDER_UUID, now + 5_000)
  assert.ok(handoffAfterNoteEdit !== null)
  assert.equal(handoffAfterNoteEdit.note, 'Ghi chú đã cập nhật mới')

  // Changing amount invalidates quote immediately while keeping verified recipient
  updateTransferDraft(SENDER_UUID, { amount: '200000' })
  assert.equal(getActiveP2pQuoteHandoff(SENDER_UUID, now + 5_000), null)
  assert.equal(getPaymentFlowSnapshot(SENDER_UUID).recipient?.authUserId, RECIPIENT_UUID)

  // Changing recipientQuery clears BOTH recipient and quote immediately
  updateTransferDraft(SENDER_UUID, { recipientQuery: '0911000111' })
  const afterRecipientEdit = getPaymentFlowSnapshot(SENDER_UUID)
  assert.equal(afterRecipientEdit.recipient, null)
  assert.equal(afterRecipientEdit.quote, null)

  // Race 1: slow lookup 1 resolves after user already changed query -> discarded
  const slowLookupDeferred = createDeferred<unknown>()
  const lookup1Promise = performRecipientLookup(SENDER_UUID, {
    now,
    deps: {
      getOwnerId: () => SENDER_UUID,
      lookupUser: () => slowLookupDeferred.promise,
    },
  })
  updateTransferDraft(SENDER_UUID, { recipientQuery: '0922333444' })
  slowLookupDeferred.resolve({ authUserId: RECIPIENT_UUID, maskedName: 'STALE LOOKUP' })
  await lookup1Promise
  assert.equal(getPaymentFlowSnapshot(SENDER_UUID).recipient, null)

  // Race 2: quote A in flight -> user changes amount to 300000 and requests quote B -> quote A resolves late -> discarded
  await performRecipientLookup(SENDER_UUID, {
    now,
    deps: {
      getOwnerId: () => SENDER_UUID,
      lookupUser: async () => ({ authUserId: RECIPIENT_UUID, maskedName: 'NGƯỜI NHẬN MỚI' }),
    },
  })
  updateTransferDraft(SENDER_UUID, { amount: '100000' })
  const slowQuoteADeferred = createDeferred<unknown>()
  const quoteAPromise = performP2pQuote(SENDER_UUID, {
    now,
    deps: {
      getOwnerId: () => SENDER_UUID,
      requestQuote: () => slowQuoteADeferred.promise,
    },
  })

  updateTransferDraft(SENDER_UUID, { amount: '300000' })
  await performP2pQuote(SENDER_UUID, {
    now,
    deps: {
      getOwnerId: () => SENDER_UUID,
      requestQuote: async () => ({
        destinationUserId: RECIPIENT_UUID,
        amount: '300000',
        fee: 0,
        expiresAt: new Date(now + 60_000).toISOString(),
      }),
    },
  })

  slowQuoteADeferred.resolve({
    destinationUserId: RECIPIENT_UUID,
    amount: '100000',
    fee: 0,
    expiresAt: new Date(now + 60_000).toISOString(),
  })
  await quoteAPromise

  const finalHandoff = getActiveP2pQuoteHandoff(SENDER_UUID, now + 1_000)
  assert.equal(finalHandoff?.amount, '300000', 'stale quote A must never overwrite quote B')
})

// ============================================================================
// 5. Error Classification (Code Priority) & Early Source Balance Pre-check
// ============================================================================

test('5. Error Classification & Balance Check: classifies INSUFFICIENT_FUNDS identically on 400 and 422, formats LIMIT_EXCEEDED, and gates early balance check safely', () => {
  // Code-first classification: 400 vs 422 INSUFFICIENT_FUNDS return identical message
  const msg400 = describePaymentError(
    new ApiError(400, 'INSUFFICIENT_FUNDS', 'Insufficient funds raw')
  )
  const msg422 = describePaymentError(
    new ApiError(422, 'INSUFFICIENT_FUNDS', 'Unprocessable insufficient')
  )
  assert.equal(msg400, 'Số dư khả dụng trong ví không đủ.')
  assert.equal(msg400, msg422)

  // Early balance check blocks when availableBalance is known, and does NOT block when null
  assert.equal(validateTransferAmountInput('250000', '100000.00').valid, false)
  assert.equal(validateTransferAmountInput('250000', null).valid, true)

  // LIMIT_EXCEEDED formatting for PER_TXN, PER_DAY, PER_MONTH
  const msgTxn = describePaymentError(
    new ApiError(422, 'LIMIT_EXCEEDED', 'Limit', undefined, {
      limitType: 'PER_TXN',
      limit: '2000000.00',
      remaining: '2000000.00',
    })
  )
  const msgDay = describePaymentError(
    new ApiError(422, 'LIMIT_EXCEEDED', 'Limit', undefined, {
      limitType: 'PER_DAY',
      limit: '5000000',
      remaining: '500000',
    })
  )
  const msgMonth = describePaymentError(
    new ApiError(422, 'LIMIT_EXCEEDED', 'Limit', undefined, {
      limitType: 'PER_MONTH',
      limit: '20000000.00',
      remaining: '1000000.00',
    })
  )
  assert.ok(msgTxn.includes('2.000.000 ₫'))
  assert.ok(msgDay.includes('5.000.000 ₫') && msgDay.includes('500.000 ₫'))
  assert.ok(msgMonth.includes('20.000.000 ₫') && msgMonth.includes('1.000.000 ₫'))

  assert.equal(
    describePaymentError(
      new ApiError(404, 'DESTINATION_WALLET_NOT_FOUND', 'Recipient wallet missing')
    ),
    'Người nhận chưa kích hoạt ví FinVault.'
  )

  // 401 / 500 / TIMEOUT / NETWORK_ERROR never expose raw English server strings
  const msg500 = describePaymentError(
    new ApiError(500, 'INTERNAL_ERROR', 'PrismaClientKnownRequestError: connection refused')
  )
  const msg401 = describePaymentError(new ApiError(401, 'UNAUTHORIZED', 'Invalid Bearer JWT'))
  const msgTimeout = describePaymentError(
    new ApiError(0, 'TIMEOUT', 'timeout exceeded', undefined, undefined, true, false)
  )
  const msgNet = describePaymentError(
    new ApiError(0, 'NETWORK_ERROR', 'ECONNREFUSED', undefined, undefined, false, true)
  )
  assert.ok(!msg500.includes('Prisma'))
  assert.ok(!msg401.includes('JWT'))
  assert.equal(msgTimeout, 'Máy chủ phản hồi quá lâu. Vui lòng thử lại.')
  assert.match(msgNet, /Không thể kết nối máy chủ/)
})

// ============================================================================
// 6. Session Isolation (C05/C06), Owner Eviction & Handoff Hygiene
// ============================================================================

test('6. Session Isolation (C05/C06): evicts userA from RAM when userB accesses store, rejects mid-flight session change, and builds clean handoff without secrets', async () => {
  clearPaymentFlowCache()
  const now = Date.parse('2026-12-01T11:00:00.000Z')

  setPaymentAvailableBalance(SENDER_UUID, '1000000.00')
  updateTransferDraft(SENDER_UUID, {
    recipientQuery: '0901234567',
    amount: '80000',
    note: 'Chuyển khoản C05',
  })
  await performRecipientLookup(SENDER_UUID, {
    now,
    deps: {
      getOwnerId: () => SENDER_UUID,
      lookupUser: async () => ({ authUserId: RECIPIENT_UUID, maskedName: 'ĐẶNG M. T.' }),
    },
  })
  await performP2pQuote(SENDER_UUID, {
    now,
    deps: {
      getOwnerId: () => SENDER_UUID,
      requestQuote: async () => ({
        destinationUserId: RECIPIENT_UUID,
        amount: '80000',
        fee: 0,
        expiresAt: new Date(now + 60_000).toISOString(),
      }),
    },
  })

  // Verify clean handoff structure (no PIN, token, or Idempotency-Key)
  const handoff = buildP2pQuoteHandoff(getPaymentFlowSnapshot(SENDER_UUID), now + 10_000)
  assert.deepEqual(handoff, {
    ownerId: SENDER_UUID,
    destinationUserId: RECIPIENT_UUID,
    recipientMaskedName: 'ĐẶNG M. T.',
    amount: '80000',
    fee: '0',
    totalDebit: '80000',
    note: 'Chuyển khoản C05',
    expiresAt: new Date(now + 60_000).toISOString(),
  })
  assert.equal('pin' in (handoff as Record<string, unknown>), false)
  assert.equal('transactionToken' in (handoff as Record<string, unknown>), false)
  assert.equal('idempotencyKey' in (handoff as Record<string, unknown>), false)

  assert.equal(hasPaymentFlowInRam(SENDER_UUID), true)

  // When OTHER_USER_UUID accesses store, SENDER_UUID is immediately evicted from RAM!
  const userBSnap = getPaymentFlowSnapshot(OTHER_USER_UUID)
  assert.equal(userBSnap.draft.amount, '')
  assert.equal(userBSnap.recipient, null)
  assert.equal(hasPaymentFlowInRam(SENDER_UUID), false, 'previous owner evicted from RAM')

  // Mid-flight session change throws SESSION_CHANGED and writes nothing to cache
  let liveOwner: string | null = SENDER_UUID
  updateTransferDraft(SENDER_UUID, { recipientQuery: '0901234567' })
  await assert.rejects(
    () =>
      performRecipientLookup(SENDER_UUID, {
        now,
        deps: {
          getOwnerId: () => liveOwner,
          lookupUser: async () => {
            liveOwner = OTHER_USER_UUID
            return { authUserId: RECIPIENT_UUID, maskedName: 'LEAKED' }
          },
        },
      }),
    (err: unknown) => err instanceof ApiError && err.code === 'SESSION_CHANGED'
  )
  assert.equal(hasPaymentFlowInRam(SENDER_UUID), false)

  // clearPaymentFlowCache() purges all state
  updateTransferDraft(OTHER_USER_UUID, { amount: '50000' })
  assert.equal(hasPaymentFlowInRam(OTHER_USER_UUID), true)
  clearPaymentFlowCache()
  assert.equal(hasPaymentFlowInRam(OTHER_USER_UUID), false)
})

// ============================================================================
// 7. Store Pub/Sub Across Multiple Screen Instances
// ============================================================================

test('7. Store Subscription: notifies multiple screen instances, shares identical snapshot, and stops after unsubscribe', () => {
  clearPaymentFlowCache()
  const instanceASnapshots: PaymentFlowSnapshot[] = []
  const instanceBSnapshots: PaymentFlowSnapshot[] = []

  const unsubA = subscribePaymentFlow(SENDER_UUID, (snap) => instanceASnapshots.push(snap))
  const unsubB = subscribePaymentFlow(SENDER_UUID, (snap) => instanceBSnapshots.push(snap))

  // Both received initial snapshot on subscribe
  assert.equal(instanceASnapshots.length, 1)
  assert.equal(instanceBSnapshots.length, 1)

  updateTransferDraft(SENDER_UUID, { recipientQuery: '0905556666', amount: '120000' })

  assert.equal(instanceASnapshots.length, 2)
  assert.equal(instanceBSnapshots.length, 2)
  assert.deepEqual(
    instanceASnapshots[instanceASnapshots.length - 1],
    instanceBSnapshots[instanceBSnapshots.length - 1]
  )

  unsubA()
  updateTransferDraft(SENDER_UUID, { note: 'Sau khi màn 1 hủy đăng ký' })

  assert.equal(instanceASnapshots.length, 2, 'unsubscribed listener must stop receiving updates')
  assert.equal(instanceBSnapshots.length, 3, 'active listener continues receiving updates')

  unsubB()
})

// ============================================================================
// 8. Static Code & Privacy Audit on payment.* Files
// ============================================================================

test('8. Static Audit: payment.{schema,adapter,query}.ts has no forbidden Number()/parseFloat()/parseInt()/toFixed(), no static lib/api or sessionStore imports, and no console logging', () => {
  const currentDir = path.dirname(fileURLToPath(import.meta.url))
  const paymentDir = path.resolve(currentDir, '../apps/mobile/src/features/payment')
  const coreFiles = ['payment.schema.ts', 'payment.adapter.ts', 'payment.query.ts']

  for (const filename of coreFiles) {
    const content = fs.readFileSync(path.join(paymentDir, filename), 'utf8')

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
    assert.equal(
      /^\s*import\s+.*from\s+['"][^'"]*(?:lib\/api|sessionStore)['"]/m.test(content),
      false,
      `${filename} must not statically import lib/api or sessionStore`
    )
  }

  const allPaymentFiles = [
    ...coreFiles,
    'types.ts',
    'usePaymentPreview.ts',
    'PaymentScreen.tsx',
    'index.ts',
  ]
  for (const filename of allPaymentFiles) {
    const content = fs.readFileSync(path.join(paymentDir, filename), 'utf8')
    assert.equal(
      /\bconsole\.(?:log|info|warn|error|debug)\s*\(/.test(content),
      false,
      `${filename} must not log recipient/amount data via console.*`
    )
  }
})
