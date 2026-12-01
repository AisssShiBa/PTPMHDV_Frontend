import { ApiError } from '@finvault/api-client'
import {
  buildP2pQuoteHandoff,
  DEFAULT_LOOKUP_COOLDOWN_MS,
  describePaymentError,
  getQuoteRemainingSeconds,
  lookupRecipientByQuery,
  parseRetryAfterMs,
  requestP2pQuote,
  type PaymentTransportDeps,
} from './payment.adapter'
import {
  isValidWireVndString,
  validateRecipientQuery,
  validateTransferAmountInput,
  validateTransferNote,
} from './payment.schema'
import type {
  LiveTransferDraft,
  LookupStateStatus,
  P2pQuoteData,
  P2pQuoteHandoff,
  PaymentFlowSnapshot,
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
  lookupEpoch: number
  quoteEpoch: number
  inFlightLookup: InFlightLookupTask | null
  inFlightQuote: InFlightQuoteTask | null
}

const stores = new Map<string, InternalPaymentFlowEntry>()
const listeners = new Map<string, Set<FlowListener>>()
let sessionExpiredRegistered = false

function defaultClock(): number {
  return +new Date()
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
    lookupEpoch: 0,
    quoteEpoch: 0,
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
    lookupEpoch: entry.lookupEpoch,
    quoteEpoch: entry.quoteEpoch,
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

/**
 * Contract C06: Whenever an ownerId accesses the store, immediately evict all other ownerIds
 * from RAM so no previous account's draft, recipient, or quote remains in memory.
 */
function evictOtherOwners(activeOwnerId: string): void {
  for (const [otherId, entry] of stores.entries()) {
    if (otherId !== activeOwnerId) {
      entry.lookupEpoch += 1
      entry.quoteEpoch += 1
      abortLookup(entry)
      abortQuote(entry)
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
      lookupEpoch: 0,
      quoteEpoch: 0,
      inFlightLookup: null,
      inFlightQuote: null,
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
 * Subscribes a listener to state changes for ownerId (shared across Transfer & Quote screens).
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
 * Passing null disables early balance blocking and defers to backend verification.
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
 * Updates transfer draft fields with strict C05/C06/C07 invalidation rules:
 * - Changing recipientQuery cancels in-flight lookup & quote, clears recipient, and invalidates quote.
 * - Changing amount cancels in-flight quote and invalidates quote while keeping verified recipient.
 * - Changing note updates note only without invalidating an active quote.
 */
export function updateTransferDraft(
  ownerId: string,
  patch: Partial<LiveTransferDraft>
): PaymentFlowSnapshot {
  const entry = getOrCreateEntry(ownerId)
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
    changed = true
  }

  if (patch.note !== undefined && patch.note !== entry.draft.note) {
    entry.draft.note = patch.note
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
 * Enforces 429 Retry-After cooldown, blocks in-flight duplicates, and guards epochs.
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
 * Deduplicates rapid double-taps while in-flight and guards against stale epoch responses.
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

/**
 * Re-requests a quote when the current quote is missing, invalidated, or expired.
 */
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

/**
 * Synchronously computes the active, non-expired P2pQuoteHandoff for ownerId, or null if invalid/expired.
 */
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

  if (!handoff && entry.quote && effectiveNow >= entry.quote.deadline && entry.quoteStatus === 'valid') {
    entry.quoteStatus = 'expired'
    notifyListeners(ownerId, snapshotEntry(entry))
  }

  return handoff
}

/**
 * Purges P2P draft, recipient, cooldowns, and quote from RAM immediately (Contract C06).
 */
export function clearPaymentFlowCache(ownerId?: string): void {
  if (ownerId) {
    const entry = stores.get(ownerId)
    if (entry) {
      entry.lookupEpoch += 1
      entry.quoteEpoch += 1
      abortLookup(entry)
      abortQuote(entry)
      stores.delete(ownerId)
    }
    notifyListeners(ownerId, createEmptySnapshot(ownerId))
    return
  }

  const allOwnerIds = new Set<string>([...stores.keys(), ...listeners.keys()])
  for (const [, entry] of stores) {
    entry.lookupEpoch += 1
    entry.quoteEpoch += 1
    abortLookup(entry)
    abortQuote(entry)
  }
  stores.clear()

  for (const id of allOwnerIds) {
    notifyListeners(id, createEmptySnapshot(id))
  }
}

export { getQuoteRemainingSeconds }
