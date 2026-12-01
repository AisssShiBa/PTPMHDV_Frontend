import { ApiError } from '@finvault/api-client'
import {
  adaptP2pCheckout,
  buildP2pQuoteHandoff,
  CONFIRM_POLL_BUDGET_MS,
  DEFAULT_LOOKUP_COOLDOWN_MS,
  describePaymentError,
  executeP2pCheckoutRequest,
  executePaymentConfirmRequest,
  fetchPaymentRecordById,
  generateSecureIdempotencyKey,
  getQuoteRemainingSeconds,
  isFlowLockedByPendingExecution,
  lookupRecipientByQuery,
  parseRetryAfterMs,
  requestP2pQuote,
  type PaymentTransportDeps,
} from './payment.adapter'
import {
  classifyPaymentStatus,
  isTerminalPaymentStatus,
  isValidWireVndString,
  PaymentContractError,
  validateRecipientQuery,
  validateTransferAmountInput,
  validateTransferNote,
} from './payment.schema'
import type {
  CheckoutAttemptPhase,
  CheckoutIntentSnapshot,
  LiveTransferDraft,
  LookupStateStatus,
  P2pCheckoutData,
  P2pQuoteData,
  P2pQuoteHandoff,
  PaymentExecutionPhase,
  PaymentFlowSnapshot,
  PaymentPinRequest,
  PaymentRecordDto,
  QuoteStateStatus,
  VerifiedRecipient,
} from './types'

type FlowListener = (snapshot: PaymentFlowSnapshot) => void

interface InFlightLookupTask {
  promise: Promise<VerifiedRecipient | null>
  controller: AbortController
  epoch: number
}

interface InFlightQuoteTask {
  promise: Promise<P2pQuoteData | null>
  controller: AbortController
  epoch: number
}

interface InFlightCheckoutTask {
  promise: Promise<CheckoutSubmissionResult | null>
  controller: AbortController
  epoch: number
}

interface InFlightExecutionTask {
  promise: Promise<PaymentRecordDto | null>
  controller: AbortController
  epoch: number
}

interface InternalCheckoutAttempt {
  idempotencyKey: string | null
  intentSignature: string | null
  intentSnapshot: CheckoutIntentSnapshot | null
  phase: CheckoutAttemptPhase
  payment: P2pCheckoutData | null
  errorMessage: string
}

interface InternalExecutionState {
  paymentId: string | null
  phase: PaymentExecutionPhase
  activePinRequestId: string | null
  consumedPinRequestIds: Set<string>
  record: PaymentRecordDto | null
  errorMessage: string
}

interface InternalPaymentFlowEntry {
  ownerId: string
  draft: LiveTransferDraft
  availableBalance: string | null
  recipient: VerifiedRecipient | null
  lookupStatus: LookupStateStatus
  lookupError: string
  lookupCooldownUntil: number
  quote: P2pQuoteData | null
  quoteStatus: QuoteStateStatus
  quoteError: string
  quoteCooldownUntil: number
  checkoutAttempt: InternalCheckoutAttempt
  execution: InternalExecutionState
  lookupEpoch: number
  quoteEpoch: number
  executionEpoch: number
  inFlightLookup: InFlightLookupTask | null
  inFlightQuote: InFlightQuoteTask | null
  inFlightCheckout: InFlightCheckoutTask | null
  inFlightExecution: InFlightExecutionTask | null
}

export interface CheckoutSubmissionResult {
  payment: P2pCheckoutData
  pinRequest: PaymentPinRequest | null
}

const stores = new Map<string, InternalPaymentFlowEntry>()
const listeners = new Map<string, Set<FlowListener>>()
let sessionExpiredRegistered = false

function defaultClock(): number {
  return +new Date()
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0 || signal?.aborted) {
    return Promise.resolve()
  }
  return new Promise<void>((resolve) => {
    const onAbort = () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

async function safeRefreshWalletAndLedger(
  ownerId: string,
  scope: { wallet: boolean; ledger: boolean },
  deps?: PaymentTransportDeps
): Promise<void> {
  if (!ownerId) return
  try {
    if (deps?.refreshWalletData) {
      await deps.refreshWalletData(ownerId, scope)
      return
    }
    const walletModule = await import('../wallet')
    if (typeof walletModule.syncWalletAfterOrder === 'function') {
      await walletModule.syncWalletAfterOrder(ownerId, {
        reason: scope.ledger ? 'p2p' : 'hold',
        scope: scope.ledger ? 'wallet-and-ledger' : 'wallet-only',
      })
      return
    }
    const tasks: Promise<unknown>[] = []
    if (scope.wallet && typeof walletModule.refreshWallet === 'function') {
      tasks.push(walletModule.refreshWallet(ownerId))
    }
    if (scope.ledger && typeof walletModule.refreshLedger === 'function') {
      tasks.push(walletModule.refreshLedger(ownerId))
    }
    await Promise.allSettled(tasks)
  } catch {
    // Wallet/ledger refresh failures must never corrupt receipt state
  }
}

function ensureSessionExpiredSubscription(): void {
  if (sessionExpiredRegistered) return
  sessionExpiredRegistered = true

  if (typeof window === 'undefined' && !('navigator' in globalThis)) {
    return
  }

  void import('../../lib/api')
    .then(({ subscribeSessionExpired }) => {
      subscribeSessionExpired(() => {
        clearPaymentFlowCache()
      })
    })
    .catch(() => {})
}

function createEmptyCheckoutAttempt(): InternalCheckoutAttempt {
  return {
    idempotencyKey: null,
    intentSignature: null,
    intentSnapshot: null,
    phase: 'idle',
    payment: null,
    errorMessage: '',
  }
}

function createEmptyExecutionState(): InternalExecutionState {
  return {
    paymentId: null,
    phase: 'idle',
    activePinRequestId: null,
    consumedPinRequestIds: new Set<string>(),
    record: null,
    errorMessage: '',
  }
}

function createEmptySnapshot(ownerId: string | null): PaymentFlowSnapshot {
  return {
    ownerId,
    draft: {
      recipientQuery: '',
      amount: '',
      note: '',
    },
    availableBalance: null,
    recipient: null,
    lookupStatus: 'idle',
    lookupError: '',
    lookupCooldownUntil: 0,
    quote: null,
    quoteStatus: 'idle',
    quoteError: '',
    quoteCooldownUntil: 0,
    checkoutAttempt: {
      idempotencyKey: null,
      intentSignature: null,
      intentSnapshot: null,
      phase: 'idle',
      payment: null,
      errorMessage: '',
    },
    execution: {
      paymentId: null,
      phase: 'idle',
      activePinRequestId: null,
      consumedRequestCount: 0,
      record: null,
      errorMessage: '',
    },
    lookupEpoch: 0,
    quoteEpoch: 0,
    executionEpoch: 0,
  }
}

function snapshotEntry(entry: InternalPaymentFlowEntry): PaymentFlowSnapshot {
  return {
    ownerId: entry.ownerId,
    draft: { ...entry.draft },
    availableBalance: entry.availableBalance,
    recipient: entry.recipient ? { ...entry.recipient } : null,
    lookupStatus: entry.lookupStatus,
    lookupError: entry.lookupError,
    lookupCooldownUntil: entry.lookupCooldownUntil,
    quote: entry.quote ? { ...entry.quote } : null,
    quoteStatus: entry.quoteStatus,
    quoteError: entry.quoteError,
    quoteCooldownUntil: entry.quoteCooldownUntil,
    checkoutAttempt: {
      idempotencyKey: entry.checkoutAttempt.idempotencyKey,
      intentSignature: entry.checkoutAttempt.intentSignature,
      intentSnapshot: entry.checkoutAttempt.intentSnapshot
        ? { ...entry.checkoutAttempt.intentSnapshot }
        : null,
      phase: entry.checkoutAttempt.phase,
      payment: entry.checkoutAttempt.payment ? { ...entry.checkoutAttempt.payment } : null,
      errorMessage: entry.checkoutAttempt.errorMessage,
    },
    execution: {
      paymentId: entry.execution.paymentId,
      phase: entry.execution.phase,
      activePinRequestId: entry.execution.activePinRequestId,
      consumedRequestCount: entry.execution.consumedPinRequestIds.size,
      record: entry.execution.record ? { ...entry.execution.record } : null,
      errorMessage: entry.execution.errorMessage,
    },
    lookupEpoch: entry.lookupEpoch,
    quoteEpoch: entry.quoteEpoch,
    executionEpoch: entry.executionEpoch,
  }
}

function notifyListeners(ownerId: string, snap: PaymentFlowSnapshot): void {
  const set = listeners.get(ownerId)
  if (!set) return
  for (const listener of set) {
    listener(snap)
  }
}

function abortLookup(entry: InternalPaymentFlowEntry): void {
  if (entry.inFlightLookup) {
    entry.inFlightLookup.controller.abort()
    entry.inFlightLookup = null
  }
}

function abortQuote(entry: InternalPaymentFlowEntry): void {
  if (entry.inFlightQuote) {
    entry.inFlightQuote.controller.abort()
    entry.inFlightQuote = null
  }
}

function abortExecutionTasks(entry: InternalPaymentFlowEntry): void {
  if (entry.inFlightCheckout) {
    entry.inFlightCheckout.controller.abort()
    entry.inFlightCheckout = null
  }
  if (entry.inFlightExecution) {
    entry.inFlightExecution.controller.abort()
    entry.inFlightExecution = null
  }
}

/**
 * Contract C06: Whenever an ownerId accesses the store, immediately evict all other ownerIds
 * from RAM and abort their active polling/network controllers.
 */
function evictOtherOwners(activeOwnerId: string): void {
  for (const [otherId, entry] of stores.entries()) {
    if (otherId !== activeOwnerId) {
      entry.lookupEpoch += 1
      entry.quoteEpoch += 1
      entry.executionEpoch += 1
      abortLookup(entry)
      abortQuote(entry)
      abortExecutionTasks(entry)
      stores.delete(otherId)
      notifyListeners(otherId, createEmptySnapshot(otherId))
    }
  }
}

function getOrCreateEntry(ownerId: string): InternalPaymentFlowEntry {
  ensureSessionExpiredSubscription()
  evictOtherOwners(ownerId)

  let entry = stores.get(ownerId)
  if (!entry) {
    entry = {
      ownerId,
      draft: {
        recipientQuery: '',
        amount: '',
        note: '',
      },
      availableBalance: null,
      recipient: null,
      lookupStatus: 'idle',
      lookupError: '',
      lookupCooldownUntil: 0,
      quote: null,
      quoteStatus: 'idle',
      quoteError: '',
      quoteCooldownUntil: 0,
      checkoutAttempt: createEmptyCheckoutAttempt(),
      execution: createEmptyExecutionState(),
      lookupEpoch: 0,
      quoteEpoch: 0,
      executionEpoch: 0,
      inFlightLookup: null,
      inFlightQuote: null,
      inFlightCheckout: null,
      inFlightExecution: null,
    }
    stores.set(ownerId, entry)
  }
  return entry
}

function isAbortSignalError(error: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) return true
  if (error && typeof error === 'object' && 'name' in error) {
    const name = (error as { name?: string }).name
    if (name === 'AbortError' || name === 'CanceledError') return true
  }
  return false
}

function isRateLimitError(error: unknown): error is ApiError {
  return (
    error instanceof ApiError &&
    (error.status === 429 ||
      error.code === 'RATE_LIMIT_EXCEEDED' ||
      error.code === 'TOO_MANY_REQUESTS')
  )
}

function extractRetrySource(error: ApiError): unknown {
  const errorWithRetry = error as ApiError & { retryAfter?: unknown }
  if (errorWithRetry.retryAfter !== undefined) {
    return errorWithRetry.retryAfter
  }
  return error.details
}

function isIndeterminateCheckoutError(error: unknown): boolean {
  if (error instanceof PaymentContractError) return false
  if (error instanceof ApiError) {
    if (error.isTimeout || error.isNetwork) return true
    if (
      error.code === 'TIMEOUT' ||
      error.code === 'NETWORK_ERROR' ||
      error.code === 'WALLET_UNAVAILABLE' ||
      error.code === 'PAYMENT_PROCESSING' ||
      error.code === 'IDEMPOTENCY_REQUEST_IN_PROGRESS'
    ) {
      return true
    }
    if (error.status >= 500 || error.status === 0) return true
    return false
  }
  return true
}

function buildPinRequestObject(
  requestId: string,
  payment: P2pCheckoutData,
  intent: CheckoutIntentSnapshot
): PaymentPinRequest {
  const totalDebit = (BigInt(payment.amount) + BigInt(intent.fee)).toString()
  return {
    requestId,
    paymentId: payment.id,
    amount: payment.amount,
    recipientMaskedName: intent.recipientMaskedName,
    fee: intent.fee,
    totalDebit,
    holdExpiresAt: payment.holdExpiresAt,
  }
}

function synthesizeRecordFromStatus(
  ownerId: string,
  paymentId: string,
  status: string,
  intent: CheckoutIntentSnapshot,
  checkoutPayment: P2pCheckoutData | null,
  nowMs: number,
  existingRecord: PaymentRecordDto | null
): PaymentRecordDto {
  const isoNow = new Date(nowMs).toISOString()
  return {
    id: paymentId,
    userId: ownerId,
    status,
    amount: existingRecord?.amount ?? checkoutPayment?.amount ?? intent.amount,
    destinationUserId: existingRecord?.destinationUserId ?? intent.destinationUserId,
    workflow: existingRecord?.workflow,
    failureCode: existingRecord?.failureCode ?? null,
    failureReason: existingRecord?.failureReason ?? null,
    holdExpiresAt: existingRecord?.holdExpiresAt ?? checkoutPayment?.holdExpiresAt ?? null,
    createdAt: existingRecord?.createdAt ?? isoNow,
    updatedAt: isoNow,
  }
}

/**
 * Inspects whether an ownerId currently holds an entry in RAM (for C06 verification).
 */
export function hasPaymentFlowInRam(ownerId: string): boolean {
  return stores.has(ownerId)
}

/**
 * Returns the immutable snapshot of the P2P transfer flow for ownerId.
 * Accessing with a valid ownerId evicts any other owner's state from RAM (Contract C06).
 */
export function getPaymentFlowSnapshot(ownerId: string | null | undefined): PaymentFlowSnapshot {
  if (!ownerId) {
    return createEmptySnapshot(null)
  }
  ensureSessionExpiredSubscription()
  evictOtherOwners(ownerId)
  const existing = stores.get(ownerId)
  if (!existing) {
    return createEmptySnapshot(ownerId)
  }
  return snapshotEntry(existing)
}

/**
 * Subscribes a listener to state changes for ownerId (shared across Transfer, Quote, Confirm & Receipt screens).
 */
export function subscribePaymentFlow(
  ownerId: string,
  listener: FlowListener
): () => void {
  ensureSessionExpiredSubscription()
  evictOtherOwners(ownerId)

  let set = listeners.get(ownerId)
  if (!set) {
    set = new Set<FlowListener>()
    listeners.set(ownerId, set)
  }
  set.add(listener)

  listener(getPaymentFlowSnapshot(ownerId))

  return () => {
    const currentSet = listeners.get(ownerId)
    if (currentSet) {
      currentSet.delete(listener)
      if (currentSet.size === 0) {
        listeners.delete(ownerId)
      }
    }
  }
}

/**
 * Stores known source wallet availableBalance (from public ../wallet) for early client validation.
 */
export function setPaymentAvailableBalance(
  ownerId: string,
  availableBalance: string | null
): void {
  if (!ownerId) return
  const entry = getOrCreateEntry(ownerId)
  const normalized =
    typeof availableBalance === 'string' && isValidWireVndString(availableBalance.trim())
      ? availableBalance.trim()
      : null

  if (entry.availableBalance === normalized) return
  entry.availableBalance = normalized
  notifyListeners(ownerId, snapshotEntry(entry))
}

/**
 * Updates transfer draft fields with strict C05/C06/C07 invalidation rules.
 * Blocks changing recipient/amount/note while a checkout or payment confirmation is unresolved ('unknown' / in-flight).
 */
export function updateTransferDraft(
  ownerId: string,
  patch: Partial<LiveTransferDraft>
): PaymentFlowSnapshot {
  const entry = getOrCreateEntry(ownerId)
  const currentSnap = snapshotEntry(entry)

  if (isFlowLockedByPendingExecution(currentSnap)) {
    entry.checkoutAttempt.errorMessage =
      'Yêu cầu trước đang xử lý hoặc chưa rõ kết quả. Giữ nguyên thông tin để kiểm tra trước khi tạo giao dịch khác.'
    const lockedSnap = snapshotEntry(entry)
    notifyListeners(ownerId, lockedSnap)
    return lockedSnap
  }

  let changed = false

  if (patch.recipientQuery !== undefined && patch.recipientQuery !== entry.draft.recipientQuery) {
    entry.draft.recipientQuery = patch.recipientQuery
    entry.lookupEpoch += 1
    entry.quoteEpoch += 1
    abortLookup(entry)
    abortQuote(entry)
    entry.recipient = null
    entry.lookupStatus = 'idle'
    entry.lookupError = ''
    if (entry.quote !== null || entry.quoteStatus !== 'idle') {
      entry.quote = null
      entry.quoteStatus = 'invalidated'
      entry.quoteError = ''
    }
    if (entry.checkoutAttempt.phase === 'rejected') {
      entry.checkoutAttempt = createEmptyCheckoutAttempt()
    }
    changed = true
  }

  if (patch.amount !== undefined && patch.amount !== entry.draft.amount) {
    entry.draft.amount = patch.amount
    entry.quoteEpoch += 1
    abortQuote(entry)
    if (entry.quote !== null || entry.quoteStatus === 'quoting' || entry.quoteStatus === 'error') {
      entry.quote = null
      entry.quoteStatus = 'invalidated'
      entry.quoteError = ''
    }
    if (entry.checkoutAttempt.phase === 'rejected') {
      entry.checkoutAttempt = createEmptyCheckoutAttempt()
    }
    changed = true
  }

  if (patch.note !== undefined && patch.note !== entry.draft.note) {
    entry.draft.note = patch.note
    if (entry.checkoutAttempt.phase === 'rejected') {
      entry.checkoutAttempt = createEmptyCheckoutAttempt()
    }
    changed = true
  }

  const snap = snapshotEntry(entry)
  if (changed) {
    notifyListeners(ownerId, snap)
  }
  return snap
}

export interface PerformLookupOptions {
  deps?: PaymentTransportDeps
  now?: number
}

/**
 * Validates and resolves recipient by exact email or phone query (Contract C06).
 */
export function performRecipientLookup(
  ownerId: string,
  options?: PerformLookupOptions
): Promise<VerifiedRecipient | null> {
  if (!ownerId) {
    return Promise.reject(
      new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
    )
  }

  const entry = getOrCreateEntry(ownerId)
  if (isFlowLockedByPendingExecution(snapshotEntry(entry))) {
    return Promise.resolve(null)
  }

  const now = options?.now ?? options?.deps?.now?.() ?? defaultClock()

  if (entry.lookupCooldownUntil > now) {
    const secs = Math.ceil((entry.lookupCooldownUntil - now) / 1000)
    entry.lookupError = `Bạn đã thao tác quá nhanh. Vui lòng thử lại sau ${secs} giây.`
    notifyListeners(ownerId, snapshotEntry(entry))
    return Promise.resolve(null)
  }

  if (entry.inFlightLookup && entry.inFlightLookup.epoch === entry.lookupEpoch) {
    return entry.inFlightLookup.promise
  }

  const validation = validateRecipientQuery(entry.draft.recipientQuery)
  if (!validation.valid) {
    entry.lookupStatus = 'error'
    entry.lookupError = validation.errorMessage
    entry.recipient = null
    notifyListeners(ownerId, snapshotEntry(entry))
    return Promise.resolve(null)
  }

  const normalizedQuery = validation.normalized
  if (
    entry.recipient &&
    entry.recipient.matchedQuery === normalizedQuery &&
    entry.lookupStatus === 'found'
  ) {
    return Promise.resolve({ ...entry.recipient })
  }

  entry.lookupEpoch += 1
  entry.quoteEpoch += 1
  abortLookup(entry)
  abortQuote(entry)
  entry.quote = null
  if (entry.quoteStatus === 'valid') {
    entry.quoteStatus = 'invalidated'
  }

  const capturedEpoch = entry.lookupEpoch
  const controller = new AbortController()

  const isCurrent = (): boolean => {
    if (controller.signal.aborted) return false
    if (stores.get(ownerId) !== entry) return false
    if (entry.lookupEpoch !== capturedEpoch) return false
    if (options?.deps?.getOwnerId && (options.deps.getOwnerId() || null) !== ownerId) {
      return false
    }
    return true
  }

  entry.lookupStatus = 'searching'
  entry.lookupError = ''
  entry.recipient = null
  notifyListeners(ownerId, snapshotEntry(entry))

  const promise = (async (): Promise<VerifiedRecipient | null> => {
    try {
      const dto = await lookupRecipientByQuery(
        {
          expectedOwnerId: ownerId,
          query: normalizedQuery,
          signal: controller.signal,
        },
        options?.deps
      )

      if (!isCurrent()) {
        return null
      }

      const verified: VerifiedRecipient = {
        authUserId: dto.authUserId,
        maskedName: dto.maskedName,
        matchedQuery: normalizedQuery,
      }
      entry.recipient = verified
      entry.lookupStatus = 'found'
      entry.lookupError = ''
      notifyListeners(ownerId, snapshotEntry(entry))
      return verified
    } catch (error: unknown) {
      if (error instanceof ApiError && error.code === 'SESSION_CHANGED') {
        clearPaymentFlowCache(ownerId)
        throw error
      }
      if (!isCurrent() || isAbortSignalError(error, controller.signal)) {
        return null
      }

      if (isRateLimitError(error)) {
        const errNow = options?.deps?.now?.() ?? options?.now ?? defaultClock()
        const waitMs = parseRetryAfterMs(
          extractRetrySource(error),
          errNow,
          DEFAULT_LOOKUP_COOLDOWN_MS
        )
        entry.lookupCooldownUntil = errNow + waitMs
        const secs = Math.ceil(waitMs / 1000)
        entry.lookupStatus = 'error'
        entry.lookupError = `Bạn đã thao tác quá nhanh. Vui lòng thử lại sau ${secs} giây.`
        entry.recipient = null
        notifyListeners(ownerId, snapshotEntry(entry))
        return null
      }

      entry.lookupStatus = 'error'
      entry.lookupError = describePaymentError(error)
      entry.recipient = null
      notifyListeners(ownerId, snapshotEntry(entry))
      return null
    } finally {
      if (entry.inFlightLookup?.controller === controller) {
        entry.inFlightLookup = null
      }
    }
  })()

  entry.inFlightLookup = { promise, controller, epoch: capturedEpoch }
  return promise
}

export interface PerformQuoteOptions {
  deps?: PaymentTransportDeps
  now?: number
  force?: boolean
}

/**
 * Validates form draft and requests a fresh P2P quote (Contract C05, C06, C07).
 */
export function performP2pQuote(
  ownerId: string,
  options?: PerformQuoteOptions
): Promise<P2pQuoteData | null> {
  if (!ownerId) {
    return Promise.reject(
      new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
    )
  }

  const entry = getOrCreateEntry(ownerId)
  if (isFlowLockedByPendingExecution(snapshotEntry(entry))) {
    return Promise.resolve(null)
  }

  const now = options?.now ?? options?.deps?.now?.() ?? defaultClock()

  if (!options?.force && entry.inFlightQuote && entry.inFlightQuote.epoch === entry.quoteEpoch) {
    return entry.inFlightQuote.promise
  }

  if (entry.quoteCooldownUntil > now) {
    const secs = Math.ceil((entry.quoteCooldownUntil - now) / 1000)
    entry.quoteError = `Bạn đã thao tác quá nhanh. Vui lòng thử lại sau ${secs} giây.`
    notifyListeners(ownerId, snapshotEntry(entry))
    return Promise.resolve(null)
  }

  if (entry.lookupStatus === 'searching' || entry.inFlightLookup) {
    entry.quoteStatus = 'error'
    entry.quoteError = 'Đang kiểm tra người nhận. Vui lòng đợi trong giây lát.'
    notifyListeners(ownerId, snapshotEntry(entry))
    return Promise.resolve(null)
  }

  if (!entry.recipient || entry.recipient.matchedQuery !== entry.draft.recipientQuery.trim()) {
    entry.quoteStatus = 'error'
    entry.quoteError = 'Vui lòng kiểm tra và xác nhận người nhận hợp lệ trước khi lấy báo giá.'
    notifyListeners(ownerId, snapshotEntry(entry))
    return Promise.resolve(null)
  }

  const amountCheck = validateTransferAmountInput(entry.draft.amount, entry.availableBalance)
  if (!amountCheck.valid) {
    entry.quoteStatus = 'error'
    entry.quoteError = amountCheck.errorMessage
    notifyListeners(ownerId, snapshotEntry(entry))
    return Promise.resolve(null)
  }

  const noteCheck = validateTransferNote(entry.draft.note)
  if (!noteCheck.valid) {
    entry.quoteStatus = 'error'
    entry.quoteError = noteCheck.errorMessage
    notifyListeners(ownerId, snapshotEntry(entry))
    return Promise.resolve(null)
  }

  entry.quoteEpoch += 1
  abortQuote(entry)

  const capturedEpoch = entry.quoteEpoch
  const controller = new AbortController()
  const destinationUserId = entry.recipient.authUserId
  const normalizedAmount = amountCheck.normalized

  const isCurrent = (): boolean => {
    if (controller.signal.aborted) return false
    if (stores.get(ownerId) !== entry) return false
    if (entry.quoteEpoch !== capturedEpoch) return false
    if (options?.deps?.getOwnerId && (options.deps.getOwnerId() || null) !== ownerId) {
      return false
    }
    return true
  }

  entry.quoteStatus = 'quoting'
  entry.quoteError = ''
  notifyListeners(ownerId, snapshotEntry(entry))

  const promise = (async (): Promise<P2pQuoteData | null> => {
    try {
      const quoteData = await requestP2pQuote(
        {
          expectedOwnerId: ownerId,
          destinationUserId,
          amount: normalizedAmount,
          receivedAt: now,
          signal: controller.signal,
        },
        options?.deps
      )

      if (!isCurrent()) {
        return null
      }

      entry.quote = quoteData
      entry.quoteStatus = 'valid'
      entry.quoteError = ''
      if (entry.checkoutAttempt.phase === 'rejected') {
        entry.checkoutAttempt = createEmptyCheckoutAttempt()
      }
      notifyListeners(ownerId, snapshotEntry(entry))
      return quoteData
    } catch (error: unknown) {
      if (error instanceof ApiError && error.code === 'SESSION_CHANGED') {
        clearPaymentFlowCache(ownerId)
        throw error
      }
      if (!isCurrent() || isAbortSignalError(error, controller.signal)) {
        return null
      }

      if (isRateLimitError(error)) {
        const errNow = options?.deps?.now?.() ?? options?.now ?? defaultClock()
        const waitMs = parseRetryAfterMs(
          extractRetrySource(error),
          errNow,
          DEFAULT_LOOKUP_COOLDOWN_MS
        )
        entry.quoteCooldownUntil = errNow + waitMs
        const secs = Math.ceil(waitMs / 1000)
        entry.quote = null
        entry.quoteStatus = 'error'
        entry.quoteError = `Bạn đã thao tác quá nhanh. Vui lòng thử lại sau ${secs} giây.`
        notifyListeners(ownerId, snapshotEntry(entry))
        return null
      }

      entry.quote = null
      entry.quoteStatus = 'error'
      entry.quoteError = describePaymentError(error)
      notifyListeners(ownerId, snapshotEntry(entry))
      return null
    } finally {
      if (entry.inFlightQuote?.controller === controller) {
        entry.inFlightQuote = null
      }
    }
  })()

  entry.inFlightQuote = { promise, controller, epoch: capturedEpoch }
  return promise
}

export function refreshQuoteIfExpired(
  ownerId: string,
  options?: PerformQuoteOptions
): Promise<P2pQuoteData | null> {
  if (!ownerId) return Promise.resolve(null)
  const now = options?.now ?? options?.deps?.now?.() ?? defaultClock()
  const entry = stores.get(ownerId)
  if (entry?.quote && getQuoteRemainingSeconds(entry.quote, now) > 0 && !options?.force) {
    return Promise.resolve({ ...entry.quote })
  }
  return performP2pQuote(ownerId, { ...options, force: true })
}

export function getActiveP2pQuoteHandoff(
  ownerId: string | null | undefined,
  now?: number
): P2pQuoteHandoff | null {
  if (!ownerId) return null
  const entry = stores.get(ownerId)
  if (!entry) return null

  const effectiveNow = now ?? defaultClock()
  const snap = snapshotEntry(entry)
  const handoff = buildP2pQuoteHandoff(snap, effectiveNow)

  if (
    !handoff &&
    entry.quote &&
    effectiveNow >= entry.quote.deadline &&
    entry.quoteStatus === 'valid'
  ) {
    entry.quoteStatus = 'expired'
    notifyListeners(ownerId, snapshotEntry(entry))
  }

  return handoff
}

// ============================================================================
// Task K05 — Checkout, One-Time PIN RequestId Confirmation & Status Polling
// ============================================================================

export interface SubmitCheckoutOptions {
  deps?: PaymentTransportDeps
  now?: number
}

/**
 * Creates or recovers a P2P checkout hold (Contract C05 & C07):
 * - Deduplicates rapid double-taps while 'submitting'.
 * - Reuses existing 'ready' payment without creating a new hold.
 * - Reuses exact Idempotency-Key + intentSnapshot when retrying an 'unknown' checkout (even if K04 quote expired).
 * - Issues a fresh key after deterministic 'rejected' failures.
 */
export function submitP2pCheckout(
  ownerId: string,
  options?: SubmitCheckoutOptions
): Promise<CheckoutSubmissionResult | null> {
  if (!ownerId) {
    return Promise.reject(
      new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
    )
  }

  const entry = getOrCreateEntry(ownerId)
  const resolveNow = (): number => options?.deps?.now?.() ?? options?.now ?? defaultClock()
  const genKey = options?.deps?.generateIdempotencyKey ?? generateSecureIdempotencyKey

  // 1. In-flight deduplication
  if (entry.inFlightCheckout && entry.inFlightCheckout.epoch === entry.executionEpoch) {
    return entry.inFlightCheckout.promise
  }

  // 2. Contract-error lock: never create another payment
  if (entry.checkoutAttempt.phase === 'contract-error') {
    return Promise.resolve(null)
  }

  // 3. Already 'ready': reuse the active held payment without calling p2pCheckout again
  if (
    entry.checkoutAttempt.phase === 'ready' &&
    entry.checkoutAttempt.payment &&
    entry.checkoutAttempt.intentSnapshot
  ) {
    const held = entry.checkoutAttempt.payment
    const intent = entry.checkoutAttempt.intentSnapshot

    if (
      entry.execution.phase === 'completed' ||
      entry.execution.phase === 'confirming' ||
      entry.execution.phase === 'checking' ||
      entry.execution.phase === 'unknown'
    ) {
      return Promise.resolve({ payment: { ...held }, pinRequest: null })
    }

    if (!entry.execution.activePinRequestId) {
      entry.execution.activePinRequestId = genKey()
      entry.execution.paymentId = held.id
      entry.execution.phase = 'awaiting-pin'
      notifyListeners(ownerId, snapshotEntry(entry))
    }

    const pinReq = buildPinRequestObject(entry.execution.activePinRequestId, held, intent)
    return Promise.resolve({ payment: { ...held }, pinRequest: pinReq })
  }

  // 4. Resolve intentSnapshot & Idempotency-Key ('unknown' recovery vs fresh quote handoff)
  let intentSnapshot: CheckoutIntentSnapshot
  let idempotencyKey: string

  if (
    entry.checkoutAttempt.phase === 'unknown' &&
    entry.checkoutAttempt.intentSnapshot &&
    entry.checkoutAttempt.idempotencyKey
  ) {
    intentSnapshot = entry.checkoutAttempt.intentSnapshot
    idempotencyKey = entry.checkoutAttempt.idempotencyKey
  } else {
    const now = resolveNow()
    const handoff = getActiveP2pQuoteHandoff(ownerId, now)
    if (!handoff) {
      entry.checkoutAttempt.phase = 'rejected'
      entry.checkoutAttempt.errorMessage =
        'Báo giá đã hết hạn hoặc không khớp thông tin hiện tại. Vui lòng lấy báo giá mới.'
      notifyListeners(ownerId, snapshotEntry(entry))
      return Promise.resolve(null)
    }

    const intentSignature = `${handoff.ownerId}|${handoff.destinationUserId}|${handoff.amount}|${handoff.note}`
    idempotencyKey = genKey()
    intentSnapshot = {
      ownerId: handoff.ownerId,
      destinationUserId: handoff.destinationUserId,
      recipientMaskedName: handoff.recipientMaskedName,
      amount: handoff.amount,
      fee: handoff.fee,
      totalDebit: handoff.totalDebit,
      note: handoff.note,
      intentSignature,
    }

    entry.checkoutAttempt = {
      idempotencyKey,
      intentSignature,
      intentSnapshot,
      phase: 'submitting',
      payment: null,
      errorMessage: '',
    }
  }

  entry.checkoutAttempt.phase = 'submitting'
  entry.checkoutAttempt.errorMessage = ''
  const capturedEpoch = entry.executionEpoch
  const controller = new AbortController()

  const isCurrent = (): boolean => {
    if (controller.signal.aborted) return false
    if (stores.get(ownerId) !== entry) return false
    if (entry.executionEpoch !== capturedEpoch) return false
    if (options?.deps?.getOwnerId && (options.deps.getOwnerId() || null) !== ownerId) {
      return false
    }
    return true
  }

  notifyListeners(ownerId, snapshotEntry(entry))

  const promise = (async (): Promise<CheckoutSubmissionResult | null> => {
    try {
      const wireDto = await executeP2pCheckoutRequest(
        {
          expectedOwnerId: ownerId,
          destinationUserId: intentSnapshot.destinationUserId,
          amount: intentSnapshot.amount,
          note: intentSnapshot.note || undefined,
          idempotencyKey,
          signal: controller.signal,
        },
        options?.deps
      )

      if (!isCurrent()) {
        return null
      }

      const receivedAt = resolveNow()
      const adapted = adaptP2pCheckout(wireDto, intentSnapshot, receivedAt)

      // Contract C07 mismatch after server hold -> contract-error (do NOT proceed to PIN or create another order)
      if (!adapted.ok) {
        entry.checkoutAttempt.phase = 'contract-error'
        entry.checkoutAttempt.errorMessage = adapted.errorMessage
        entry.execution.paymentId = wireDto.id
        entry.execution.activePinRequestId = null
        entry.execution.phase = 'idle'
        notifyListeners(ownerId, snapshotEntry(entry))
        void safeRefreshWalletAndLedger(ownerId, { wallet: true, ledger: false }, options?.deps)
        return null
      }

      const checkoutData = adapted.data
      entry.checkoutAttempt.payment = checkoutData
      entry.checkoutAttempt.phase = 'ready'
      entry.checkoutAttempt.errorMessage = ''

      const statusCategory = classifyPaymentStatus(checkoutData.status)

      // Replayed checkout already reached a terminal status
      if (statusCategory === 'success' || statusCategory === 'closed') {
        const finalRecord = synthesizeRecordFromStatus(
          ownerId,
          checkoutData.id,
          checkoutData.status,
          intentSnapshot,
          checkoutData,
          receivedAt,
          null
        )
        entry.execution = {
          paymentId: checkoutData.id,
          phase: 'completed',
          activePinRequestId: null,
          consumedPinRequestIds: entry.execution.consumedPinRequestIds,
          record: finalRecord,
          errorMessage: '',
        }
        notifyListeners(ownerId, snapshotEntry(entry))
        void safeRefreshWalletAndLedger(ownerId, { wallet: true, ledger: true }, options?.deps)
        return { payment: { ...checkoutData }, pinRequest: null }
      }

      if (statusCategory === 'unknown') {
        entry.execution = {
          paymentId: checkoutData.id,
          phase: 'unknown',
          activePinRequestId: null,
          consumedPinRequestIds: entry.execution.consumedPinRequestIds,
          record: synthesizeRecordFromStatus(
            ownerId,
            checkoutData.id,
            checkoutData.status,
            intentSnapshot,
            checkoutData,
            receivedAt,
            null
          ),
          errorMessage: 'Trạng thái giao dịch chưa xác định. Vui lòng kiểm tra lại trạng thái.',
        }
        notifyListeners(ownerId, snapshotEntry(entry))
        void safeRefreshWalletAndLedger(ownerId, { wallet: true, ledger: false }, options?.deps)
        return { payment: { ...checkoutData }, pinRequest: null }
      }

      // Normal PENDING hold ready for PIN verification
      const requestId = genKey()
      entry.execution = {
        paymentId: checkoutData.id,
        phase: 'awaiting-pin',
        activePinRequestId: requestId,
        consumedPinRequestIds: entry.execution.consumedPinRequestIds,
        record: null,
        errorMessage: '',
      }
      notifyListeners(ownerId, snapshotEntry(entry))
      void safeRefreshWalletAndLedger(ownerId, { wallet: true, ledger: false }, options?.deps)

      const pinRequest = buildPinRequestObject(requestId, checkoutData, intentSnapshot)
      return { payment: { ...checkoutData }, pinRequest }
    } catch (error: unknown) {
      if (error instanceof ApiError && error.code === 'SESSION_CHANGED') {
        clearPaymentFlowCache(ownerId)
        throw error
      }
      if (!isCurrent() || isAbortSignalError(error, controller.signal)) {
        return null
      }

      if (isIndeterminateCheckoutError(error)) {
        entry.checkoutAttempt.phase = 'unknown'
        entry.checkoutAttempt.errorMessage =
          'Chưa xác định được kết quả giữ tiền do kết nối gián đoạn. Bấm thử lại để kiểm tra cùng giao dịch; không tạo khoản mới.'
        notifyListeners(ownerId, snapshotEntry(entry))
        return null
      }

      if (isRateLimitError(error)) {
        const errNow = resolveNow()
        const waitMs = parseRetryAfterMs(
          extractRetrySource(error),
          errNow,
          DEFAULT_LOOKUP_COOLDOWN_MS
        )
        entry.quoteCooldownUntil = errNow + waitMs
      }

      // Deterministic failure -> clear idempotencyKey so the next attempt receives a fresh key
      entry.checkoutAttempt = {
        idempotencyKey: null,
        intentSignature: null,
        intentSnapshot: null,
        phase: 'rejected',
        payment: null,
        errorMessage: describePaymentError(error),
      }
      notifyListeners(ownerId, snapshotEntry(entry))
      return null
    } finally {
      if (entry.inFlightCheckout?.controller === controller) {
        entry.inFlightCheckout = null
      }
    }
  })()

  entry.inFlightCheckout = { promise, controller, epoch: capturedEpoch }
  return promise
}

/**
 * Cancels an open PIN request without cancelling or recreating the held payment on server.
 * Issues a fresh requestId so the user can reopen PIN verification for the same paymentId.
 */
export function cancelPinRequest(
  ownerId: string,
  requestId?: string,
  deps?: Pick<PaymentTransportDeps, 'generateIdempotencyKey'>
): PaymentPinRequest | null {
  if (!ownerId) return null
  const entry = stores.get(ownerId)
  if (!entry || !entry.checkoutAttempt.payment || !entry.checkoutAttempt.intentSnapshot) {
    return null
  }
  if (
    entry.execution.phase !== 'awaiting-pin' &&
    entry.execution.phase !== 'pin-required'
  ) {
    return null
  }

  if (requestId) {
    entry.execution.consumedPinRequestIds.add(requestId)
  } else if (entry.execution.activePinRequestId) {
    entry.execution.consumedPinRequestIds.add(entry.execution.activePinRequestId)
  }

  const genKey = deps?.generateIdempotencyKey ?? generateSecureIdempotencyKey
  const nextRequestId = genKey()
  entry.execution.activePinRequestId = nextRequestId
  entry.execution.phase = 'awaiting-pin'
  notifyListeners(ownerId, snapshotEntry(entry))

  return buildPinRequestObject(
    nextRequestId,
    entry.checkoutAttempt.payment,
    entry.checkoutAttempt.intentSnapshot
  )
}

/**
 * Returns or issues an active PaymentPinRequest for the current held payment without creating a new checkout.
 */
export function openPinVerification(
  ownerId: string,
  deps?: Pick<PaymentTransportDeps, 'generateIdempotencyKey'>
): PaymentPinRequest | null {
  if (!ownerId) return null
  const entry = stores.get(ownerId)
  if (!entry || !entry.checkoutAttempt.payment || !entry.checkoutAttempt.intentSnapshot) {
    return null
  }
  if (
    entry.execution.phase !== 'awaiting-pin' &&
    entry.execution.phase !== 'pin-required'
  ) {
    return null
  }

  const genKey = deps?.generateIdempotencyKey ?? generateSecureIdempotencyKey
  if (!entry.execution.activePinRequestId) {
    entry.execution.activePinRequestId = genKey()
    notifyListeners(ownerId, snapshotEntry(entry))
  }

  return buildPinRequestObject(
    entry.execution.activePinRequestId,
    entry.checkoutAttempt.payment,
    entry.checkoutAttempt.intentSnapshot
  )
}

export interface ConfirmPaymentOptions {
  deps?: PaymentTransportDeps
  now?: number
  pollBudgetMs?: number
}

async function pollPaymentUntilResolved(
  ownerId: string,
  entry: InternalPaymentFlowEntry,
  paymentId: string,
  controller: AbortController,
  capturedEpoch: number,
  options?: ConfirmPaymentOptions
): Promise<PaymentRecordDto | null> {
  const resolveNow = (): number => options?.deps?.now?.() ?? options?.now ?? defaultClock()
  const sleepFn = options?.deps?.sleep ?? defaultSleep
  const budgetMs = options?.pollBudgetMs ?? CONFIRM_POLL_BUDGET_MS
  const deadline = resolveNow() + budgetMs

  const isCurrent = (): boolean => {
    if (controller.signal.aborted) return false
    if (stores.get(ownerId) !== entry) return false
    if (entry.executionEpoch !== capturedEpoch) return false
    if (options?.deps?.getOwnerId && (options.deps.getOwnerId() || null) !== ownerId) {
      return false
    }
    return true
  }

  entry.execution.phase = 'checking'
  entry.execution.errorMessage = 'Đang đối soát trạng thái giao dịch với máy chủ…'
  notifyListeners(ownerId, snapshotEntry(entry))

  let attemptIndex = 0
  while (isCurrent()) {
    try {
      const record = await fetchPaymentRecordById(
        {
          expectedOwnerId: ownerId,
          paymentId,
          signal: controller.signal,
        },
        options?.deps
      )

      if (!isCurrent()) {
        return null
      }

      entry.execution.record = record
      const category = classifyPaymentStatus(record.status)

      if (category === 'success' || category === 'closed') {
        entry.execution.phase = 'completed'
        entry.execution.errorMessage = ''
        notifyListeners(ownerId, snapshotEntry(entry))
        void safeRefreshWalletAndLedger(ownerId, { wallet: true, ledger: true }, options?.deps)
        return record
      }

      if (category === 'unknown') {
        entry.execution.phase = 'unknown'
        entry.execution.errorMessage =
          'Trạng thái giao dịch chưa xác định. Vui lòng bấm Kiểm tra lại trạng thái.'
        notifyListeners(ownerId, snapshotEntry(entry))
        return record
      }

      notifyListeners(ownerId, snapshotEntry(entry))
    } catch (pollErr: unknown) {
      if (pollErr instanceof ApiError && pollErr.code === 'SESSION_CHANGED') {
        clearPaymentFlowCache(ownerId)
        throw pollErr
      }
      if (!isCurrent() || isAbortSignalError(pollErr, controller.signal)) {
        return null
      }
      if (
        pollErr instanceof ApiError &&
        (pollErr.status === 401 || pollErr.status === 403 || pollErr.status === 404)
      ) {
        break
      }
    }

    const remainingMs = deadline - resolveNow()
    if (remainingMs <= 0) {
      break
    }

    const stepMs = 500 * 2 ** Math.min(attemptIndex, 3)
    const waitMs = Math.min(stepMs, 4000, remainingMs)
    attemptIndex += 1
    await sleepFn(waitMs, controller.signal)

    if (!isCurrent() || resolveNow() >= deadline) {
      break
    }
  }

  if (!isCurrent()) {
    return null
  }

  entry.execution.phase = 'unknown'
  entry.execution.errorMessage =
    'Chưa xác định kết quả giao dịch. Không gửi lại giao dịch mới; hãy bấm Kiểm tra lại trạng thái.'
  notifyListeners(ownerId, snapshotEntry(entry))
  return entry.execution.record
}

/**
 * Submits payment confirmation using a one-time PIN authorization token (Contract C05, C07, C12):
 * - Rejects duplicate or inactive requestId immediately without calling network.
 * - Never persists the auth token in store/state/Set/logs.
 * - Trusts terminal confirm outcomes even if a follow-up GET fails.
 * - Polls GET /payments/:id on indeterminate / 503 / 409 TXN_TOKEN_REUSED / timeout errors.
 */
export function submitPaymentConfirmation(
  ownerId: string,
  requestId: string,
  authHeaderToken: string,
  options?: ConfirmPaymentOptions
): Promise<PaymentRecordDto | null> {
  if (!ownerId) {
    return Promise.reject(
      new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
    )
  }

  const entry = stores.get(ownerId)
  if (!entry || !entry.execution.paymentId || !entry.checkoutAttempt.intentSnapshot) {
    return Promise.resolve(null)
  }

  if (typeof authHeaderToken !== 'string' || authHeaderToken.trim().length === 0) {
    return Promise.resolve(null)
  }

  if (
    !requestId ||
    entry.execution.consumedPinRequestIds.has(requestId) ||
    entry.execution.activePinRequestId !== requestId
  ) {
    return Promise.resolve(null)
  }

  if (entry.inFlightExecution) {
    return Promise.resolve(null)
  }

  // Consume requestId immediately BEFORE sending network call so replay is impossible
  entry.execution.consumedPinRequestIds.add(requestId)
  entry.execution.activePinRequestId = null
  entry.execution.phase = 'confirming'
  entry.execution.errorMessage = ''

  const paymentId = entry.execution.paymentId
  const intent = entry.checkoutAttempt.intentSnapshot
  const resolveNow = (): number => options?.deps?.now?.() ?? options?.now ?? defaultClock()
  const genKey = options?.deps?.generateIdempotencyKey ?? generateSecureIdempotencyKey
  const capturedEpoch = entry.executionEpoch
  const controller = new AbortController()

  const isCurrent = (): boolean => {
    if (controller.signal.aborted) return false
    if (stores.get(ownerId) !== entry) return false
    if (entry.executionEpoch !== capturedEpoch) return false
    if (options?.deps?.getOwnerId && (options.deps.getOwnerId() || null) !== ownerId) {
      return false
    }
    return true
  }

  notifyListeners(ownerId, snapshotEntry(entry))

  const promise = (async (): Promise<PaymentRecordDto | null> => {
    try {
      const confirmRes = await executePaymentConfirmRequest(
        {
          expectedOwnerId: ownerId,
          paymentId,
          authHeaderToken: authHeaderToken.trim(),
          signal: controller.signal,
        },
        options?.deps
      )

      if (!isCurrent()) {
        return null
      }

      if (isTerminalPaymentStatus(confirmRes.status)) {
        const confirmedRecord =
          confirmRes.record ??
          synthesizeRecordFromStatus(
            ownerId,
            paymentId,
            confirmRes.status,
            intent,
            entry.checkoutAttempt.payment,
            resolveNow(),
            entry.execution.record
          )

        entry.execution.phase = 'completed'
        entry.execution.record = confirmedRecord
        entry.execution.errorMessage = ''
        notifyListeners(ownerId, snapshotEntry(entry))
        void safeRefreshWalletAndLedger(ownerId, { wallet: true, ledger: true }, options?.deps)

        // Best-effort GET sync to enrich timestamps; if GET fails, KEEP confirm's terminal result!
        try {
          const synced = await fetchPaymentRecordById(
            {
              expectedOwnerId: ownerId,
              paymentId,
              signal: controller.signal,
            },
            options?.deps
          )
          if (isCurrent() && isTerminalPaymentStatus(synced.status)) {
            entry.execution.record = synced
            notifyListeners(ownerId, snapshotEntry(entry))
            return synced
          }
        } catch (syncErr: unknown) {
          if (syncErr instanceof ApiError && syncErr.code === 'SESSION_CHANGED') {
            clearPaymentFlowCache(ownerId)
            throw syncErr
          }
          // Preserve confirmedRecord without downgrading to 'unknown'
        }

        return entry.execution.record
      }

      // Non-terminal confirm status -> poll GET /payments/:id
      return await pollPaymentUntilResolved(
        ownerId,
        entry,
        paymentId,
        controller,
        capturedEpoch,
        options
      )
    } catch (error: unknown) {
      if (error instanceof ApiError && error.code === 'SESSION_CHANGED') {
        clearPaymentFlowCache(ownerId)
        throw error
      }
      if (!isCurrent() || isAbortSignalError(error, controller.signal)) {
        return null
      }

      // 410 PAYMENT_EXPIRED -> terminal EXPIRED
      if (
        error instanceof ApiError &&
        (error.code === 'PAYMENT_EXPIRED' || error.status === 410)
      ) {
        const expiredRecord = synthesizeRecordFromStatus(
          ownerId,
          paymentId,
          'EXPIRED',
          intent,
          entry.checkoutAttempt.payment,
          resolveNow(),
          entry.execution.record
        )
        entry.execution.phase = 'completed'
        entry.execution.record = expiredRecord
        entry.execution.errorMessage = describePaymentError(error)
        notifyListeners(ownerId, snapshotEntry(entry))
        void safeRefreshWalletAndLedger(ownerId, { wallet: true, ledger: true }, options?.deps)
        return expiredRecord
      }

      // TXN_TOKEN_EXPIRED -> inspect GET /payments/:id; if still PENDING & IDLE & hold valid -> pin-required
      if (
        error instanceof ApiError &&
        (error.code === 'TXN_TOKEN_EXPIRED' || error.code === 'TRANSACTION_TOKEN_EXPIRED')
      ) {
        try {
          const synced = await fetchPaymentRecordById(
            {
              expectedOwnerId: ownerId,
              paymentId,
              signal: controller.signal,
            },
            options?.deps
          )
          if (!isCurrent()) return null

          entry.execution.record = synced
          if (isTerminalPaymentStatus(synced.status)) {
            entry.execution.phase = 'completed'
            entry.execution.errorMessage = ''
            notifyListeners(ownerId, snapshotEntry(entry))
            void safeRefreshWalletAndLedger(ownerId, { wallet: true, ledger: true }, options?.deps)
            return synced
          }

          const nowMs = resolveNow()
          const holdNotLocked = !synced.workflow || synced.workflow === 'IDLE'
          const holdNotExpired =
            !synced.holdExpiresAt || Date.parse(synced.holdExpiresAt) > nowMs

          if (synced.status === 'PENDING' && holdNotLocked && holdNotExpired) {
            entry.execution.activePinRequestId = genKey()
            entry.execution.phase = 'pin-required'
            entry.execution.errorMessage =
              'Phiên xác thực mã PIN đã hết hạn. Vui lòng nhập lại mã PIN để lấy mã xác thực mới.'
            notifyListeners(ownerId, snapshotEntry(entry))
            return synced
          }
        } catch (checkErr: unknown) {
          if (checkErr instanceof ApiError && checkErr.code === 'SESSION_CHANGED') {
            clearPaymentFlowCache(ownerId)
            throw checkErr
          }
        }

        return await pollPaymentUntilResolved(
          ownerId,
          entry,
          paymentId,
          controller,
          capturedEpoch,
          options
        )
      }

      // Deterministic token/PIN mismatch before capture -> check status once; if still PENDING/IDLE allow fresh PIN
      if (error instanceof ApiError && error.code === 'TXN_TOKEN_MISMATCH') {
        try {
          const synced = await fetchPaymentRecordById(
            { expectedOwnerId: ownerId, paymentId, signal: controller.signal },
            options?.deps
          )
          if (!isCurrent()) return null
          entry.execution.record = synced
          if (isTerminalPaymentStatus(synced.status)) {
            entry.execution.phase = 'completed'
            entry.execution.errorMessage = ''
            notifyListeners(ownerId, snapshotEntry(entry))
            void safeRefreshWalletAndLedger(ownerId, { wallet: true, ledger: true }, options?.deps)
            return synced
          }
          if (synced.status === 'PENDING' && (!synced.workflow || synced.workflow === 'IDLE')) {
            entry.execution.activePinRequestId = genKey()
            entry.execution.phase = 'pin-required'
            entry.execution.errorMessage = describePaymentError(error)
            notifyListeners(ownerId, snapshotEntry(entry))
            return synced
          }
        } catch {
          // Fall through to poll
        }
      }

      // Indeterminate / reconciliation / TXN_TOKEN_REUSED / PAYMENT_ALREADY_CONFIRMED / timeout / network / 5xx -> poll GET /payments/:id
      return await pollPaymentUntilResolved(
        ownerId,
        entry,
        paymentId,
        controller,
        capturedEpoch,
        options
      )
    } finally {
      if (entry.inFlightExecution?.controller === controller) {
        entry.inFlightExecution = null
      }
    }
  })()

  entry.inFlightExecution = { promise, controller, epoch: capturedEpoch }
  return promise
}

/**
 * Queries GET /api/payments/:id manually for the active payment (used by "Kiểm tra lại trạng thái").
 */
export function checkActivePaymentStatus(
  ownerId: string,
  options?: Omit<ConfirmPaymentOptions, 'pollBudgetMs'>
): Promise<PaymentRecordDto | null> {
  if (!ownerId) {
    return Promise.reject(
      new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
    )
  }

  const entry = stores.get(ownerId)
  const paymentId = entry?.execution.paymentId ?? entry?.checkoutAttempt.payment?.id ?? null
  if (!entry || !paymentId) {
    return Promise.resolve(null)
  }

  if (entry.inFlightExecution) {
    return entry.inFlightExecution.promise
  }

  const genKey = options?.deps?.generateIdempotencyKey ?? generateSecureIdempotencyKey
  const resolveNow = (): number => options?.deps?.now?.() ?? options?.now ?? defaultClock()
  const capturedEpoch = entry.executionEpoch
  const controller = new AbortController()

  const isCurrent = (): boolean => {
    if (controller.signal.aborted) return false
    if (stores.get(ownerId) !== entry) return false
    if (entry.executionEpoch !== capturedEpoch) return false
    if (options?.deps?.getOwnerId && (options.deps.getOwnerId() || null) !== ownerId) {
      return false
    }
    return true
  }

  entry.execution.phase = 'checking'
  entry.execution.errorMessage = ''
  notifyListeners(ownerId, snapshotEntry(entry))

  const promise = (async (): Promise<PaymentRecordDto | null> => {
    try {
      const record = await fetchPaymentRecordById(
        {
          expectedOwnerId: ownerId,
          paymentId,
          signal: controller.signal,
        },
        options?.deps
      )

      if (!isCurrent()) {
        return null
      }

      entry.execution.record = record
      const category = classifyPaymentStatus(record.status)

      if (category === 'success' || category === 'closed') {
        entry.execution.phase = 'completed'
        entry.execution.errorMessage = ''
        notifyListeners(ownerId, snapshotEntry(entry))
        void safeRefreshWalletAndLedger(ownerId, { wallet: true, ledger: true }, options?.deps)
        return record
      }

      if (category === 'unknown') {
        entry.execution.phase = 'unknown'
        entry.execution.errorMessage =
          'Trạng thái giao dịch chưa xác định. Vui lòng kiểm tra lại sau giây lát.'
        notifyListeners(ownerId, snapshotEntry(entry))
        return record
      }

      // Still PENDING & IDLE & hold valid -> allow fresh PIN verification if no capture started
      const holdIdle = !record.workflow || record.workflow === 'IDLE'
      const holdValid = !record.holdExpiresAt || Date.parse(record.holdExpiresAt) > resolveNow()
      if (record.status === 'PENDING' && holdIdle && holdValid) {
        entry.execution.activePinRequestId = genKey()
        entry.execution.phase = 'pin-required'
        entry.execution.errorMessage =
          'Đơn thanh toán vẫn đang chờ xác thực mã PIN trên máy chủ.'
        notifyListeners(ownerId, snapshotEntry(entry))
        return record
      }

      entry.execution.phase = 'unknown'
      entry.execution.errorMessage =
        'Giao dịch đang được hệ thống đối soát xử lý. Vui lòng kiểm tra lại sau giây lát; không tạo khoản mới.'
      notifyListeners(ownerId, snapshotEntry(entry))
      return record
    } catch (error: unknown) {
      if (error instanceof ApiError && error.code === 'SESSION_CHANGED') {
        clearPaymentFlowCache(ownerId)
        throw error
      }
      if (!isCurrent() || isAbortSignalError(error, controller.signal)) {
        return null
      }

      entry.execution.phase = 'unknown'
      entry.execution.errorMessage = describePaymentError(error)
      notifyListeners(ownerId, snapshotEntry(entry))
      return null
    } finally {
      if (entry.inFlightExecution?.controller === controller) {
        entry.inFlightExecution = null
      }
    }
  })()

  entry.inFlightExecution = { promise, controller, epoch: capturedEpoch }
  return promise
}

/**
 * Resets the P2P transfer flow to start a brand-new transfer ONLY when the current payment
 * is NOT in an indeterminate or active processing state ('submitting' / 'confirming' / 'checking' / 'unknown' / 'contract-error').
 */
export function resetPaymentFlowForNewTransfer(ownerId: string): boolean {
  if (!ownerId) return false
  const entry = stores.get(ownerId)
  if (!entry) return true

  if (isFlowLockedByPendingExecution(snapshotEntry(entry))) {
    return false
  }

  if (
    entry.execution.phase === 'completed' &&
    entry.execution.record &&
    !isTerminalPaymentStatus(entry.execution.record.status)
  ) {
    return false
  }

  entry.lookupEpoch += 1
  entry.quoteEpoch += 1
  entry.executionEpoch += 1
  abortLookup(entry)
  abortQuote(entry)
  abortExecutionTasks(entry)

  entry.draft = { recipientQuery: '', amount: '', note: '' }
  entry.recipient = null
  entry.lookupStatus = 'idle'
  entry.lookupError = ''
  entry.quote = null
  entry.quoteStatus = 'idle'
  entry.quoteError = ''
  entry.checkoutAttempt = createEmptyCheckoutAttempt()
  entry.execution = createEmptyExecutionState()

  notifyListeners(ownerId, snapshotEntry(entry))
  return true
}

/**
 * Purges P2P draft, recipient, cooldowns, quote, checkout, and active polling from RAM immediately (Contract C06).
 */
export function clearPaymentFlowCache(ownerId?: string): void {
  if (ownerId) {
    const entry = stores.get(ownerId)
    if (entry) {
      entry.lookupEpoch += 1
      entry.quoteEpoch += 1
      entry.executionEpoch += 1
      abortLookup(entry)
      abortQuote(entry)
      abortExecutionTasks(entry)
      stores.delete(ownerId)
    }
    notifyListeners(ownerId, createEmptySnapshot(ownerId))
    return
  }

  const allOwnerIds = new Set<string>([...stores.keys(), ...listeners.keys()])
  for (const [, entry] of stores) {
    entry.lookupEpoch += 1
    entry.quoteEpoch += 1
    entry.executionEpoch += 1
    abortLookup(entry)
    abortQuote(entry)
    abortExecutionTasks(entry)
  }
  stores.clear()

  for (const id of allOwnerIds) {
    notifyListeners(id, createEmptySnapshot(id))
  }
}

export { getQuoteRemainingSeconds }
