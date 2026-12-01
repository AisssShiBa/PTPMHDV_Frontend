import { ApiError } from '@finvault/api-client'
import { computeWalletOverviewState, fetchMyWalletOverview } from './wallet.adapter'
import { isValidVndMoneyString, WalletContractError } from './wallet.schema'
import { clearLedgerCache } from './ledger.query'
import type { WalletOverviewData, WalletOverviewState } from './types'

type Listener = (state: WalletOverviewState) => void

export interface WalletQueryDeps {
  fetchOverview?: (ownerId: string, signal: AbortSignal) => Promise<WalletOverviewData>
  getOwnerId?: () => string | null | undefined
  now?: () => number
}

export interface FetchWalletOptions {
  force?: boolean
  background?: boolean
  deps?: WalletQueryDeps
}

interface InFlightWalletRequest {
  promise: Promise<WalletOverviewData>
  controller: AbortController
  epoch: number
}

const cache = new Map<string, WalletOverviewData>()
const inFlight = new Map<string, InFlightWalletRequest>()
const epochs = new Map<string, number>()
const listeners = new Map<string, Set<Listener>>()
const clearHooks = new Set<() => void>()

export function registerWalletCacheClearHook(hook: () => void): () => void {
  clearHooks.add(hook)
  return () => {
    clearHooks.delete(hook)
  }
}

function stripVndFraction(value: string): string {
  const trimmed = value.trim()
  return trimmed.endsWith('.00') ? trimmed.slice(0, -3) : trimmed
}

/**
 * Verifies Contract A8 balance invariant without mutating or locally recalculating server figures:
 * balance, heldBalance, and availableBalance must be valid non-negative VND integer strings
 * and BigInt(balance) - BigInt(heldBalance) === BigInt(availableBalance).
 */
export function isWalletBalanceInvariantValid(data: WalletOverviewData): boolean {
  if (
    !data ||
    !isValidVndMoneyString(data.balance) ||
    !isValidVndMoneyString(data.heldBalance) ||
    !isValidVndMoneyString(data.availableBalance)
  ) {
    return false
  }
  try {
    const balance = BigInt(stripVndFraction(data.balance))
    const heldBalance = BigInt(stripVndFraction(data.heldBalance))
    const availableBalance = BigInt(stripVndFraction(data.availableBalance))
    if (balance < 0n || heldBalance < 0n || availableBalance < 0n) {
      return false
    }
    return balance - heldBalance === availableBalance
  } catch {
    return false
  }
}

function buildSuccessState(data: WalletOverviewData): WalletOverviewState {
  return computeWalletOverviewState(
    {
      id: 1,
      userId: data.userId,
      balance: data.balance,
      heldBalance: data.heldBalance,
      availableBalance: data.availableBalance,
      currency: data.currency,
      status: data.status,
      kycTier: data.kycTier,
      dailyLimit: data.limits.dailyLimit ?? undefined,
      dailyUsed: data.limits.dailyUsed ?? undefined,
      monthlyLimit: data.limits.monthlyLimit ?? undefined,
      monthlyUsed: data.limits.monthlyUsed ?? undefined,
      updatedAt: data.updatedAt,
    },
    null,
    false
  )
}

function bumpEpoch(ownerId: string): number {
  const next = (epochs.get(ownerId) ?? 0) + 1
  epochs.set(ownerId, next)
  return next
}

function getEpoch(ownerId: string): number {
  return epochs.get(ownerId) ?? 0
}

function notify(ownerId: string, state: WalletOverviewState): void {
  const set = listeners.get(ownerId)
  if (set) {
    for (const listener of set) {
      listener(state)
    }
  }
}

function evictOtherOwners(activeOwnerId: string): void {
  for (const [ownerId, req] of inFlight) {
    if (ownerId !== activeOwnerId) {
      bumpEpoch(ownerId)
      req.controller.abort()
      inFlight.delete(ownerId)
    }
  }
  for (const ownerId of Array.from(cache.keys())) {
    if (ownerId !== activeOwnerId) {
      bumpEpoch(ownerId)
      cache.delete(ownerId)
      notify(ownerId, {
        status: 'empty',
        data: null,
        errorMessage: '',
        displayRows: [],
      })
    }
  }
}

/**
 * Inspects whether an ownerId currently holds wallet overview data in RAM (for C06 verification).
 */
export function hasWalletInRam(ownerId: string): boolean {
  return cache.has(ownerId)
}

/**
 * Returns the cached state for an owner if present.
 */
export function getWalletState(ownerId: string | null): WalletOverviewState {
  if (!ownerId) {
    return {
      status: 'empty',
      data: null,
      errorMessage: '',
      displayRows: [],
    }
  }

  const cached = cache.get(ownerId)
  if (cached) {
    return buildSuccessState(cached)
  }

  return {
    status: 'loading',
    data: null,
    errorMessage: '',
    displayRows: [],
  }
}

/**
 * Fetches wallet overview with epoch/AbortController race protection, A8 invariant guard,
 * non-destructive background refresh, and Contract C06 owner isolation.
 */
export async function fetchWallet(
  ownerId: string,
  options?: FetchWalletOptions
): Promise<WalletOverviewData> {
  if (!ownerId) {
    throw new Error('Owner ID is required to fetch wallet')
  }

  evictOtherOwners(ownerId)

  const deps = options?.deps
  if (deps?.getOwnerId && (deps.getOwnerId() || null) !== ownerId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
  }

  // Return cached copy if not forced
  if (!options?.force) {
    const cached = cache.get(ownerId)
    if (cached) return cached
  }

  const existing = inFlight.get(ownerId)
  if (existing) {
    if (!options?.force) {
      return existing.promise
    }
    // Force refresh supersedes any stale pre-mutation in-flight request
    existing.controller.abort()
    inFlight.delete(ownerId)
  }

  const capturedEpoch = bumpEpoch(ownerId)
  const controller = new AbortController()
  const hadCachedBefore = cache.has(ownerId)
  const fetchFn =
    deps?.fetchOverview ?? ((id: string, sig: AbortSignal) => fetchMyWalletOverview(id, sig))

  const isCurrent = (): boolean => {
    if (controller.signal.aborted) return false
    if (getEpoch(ownerId) !== capturedEpoch) return false
    if (deps?.getOwnerId && (deps.getOwnerId() || null) !== ownerId) return false
    return true
  }

  const promise = (async (): Promise<WalletOverviewData> => {
    try {
      // Non-destructive: only emit loading skeleton when there is no cached wallet yet
      if (!hadCachedBefore && !options?.background) {
        notify(ownerId, {
          status: 'loading',
          data: null,
          errorMessage: '',
          displayRows: [],
        })
      }

      const data = await fetchFn(ownerId, controller.signal)

      if (!isCurrent()) {
        throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi hoặc yêu cầu đã cũ.')
      }

      // Contract A8: reject invariant violation without mutating or overwriting valid cache
      if (!isWalletBalanceInvariantValid(data)) {
        throw new WalletContractError(
          'WALLET_BALANCE_INVARIANT_VIOLATION',
          'Dữ liệu số dư ví không khớp bất biến hệ thống.'
        )
      }

      cache.set(ownerId, data)
      notify(ownerId, buildSuccessState(data))
      return data
    } catch (error) {
      if (!isCurrent()) {
        throw error
      }
      // Non-destructive: preserve valid cached data on background/force refresh failure
      const preserved = cache.get(ownerId)
      if (preserved) {
        notify(ownerId, buildSuccessState(preserved))
      } else {
        notify(ownerId, computeWalletOverviewState(null, error, false))
      }
      throw error
    } finally {
      if (inFlight.get(ownerId)?.controller === controller) {
        inFlight.delete(ownerId)
      }
    }
  })()

  inFlight.set(ownerId, { promise, controller, epoch: capturedEpoch })
  return promise
}

/**
 * Forces refetch of wallet data from server, superseding any stale in-flight request.
 */
export function refreshWallet(
  ownerId: string,
  options?: Omit<FetchWalletOptions, 'force'>
): Promise<WalletOverviewData> {
  return fetchWallet(ownerId, { ...options, force: true, background: true })
}

/**
 * Subscribes a callback to state changes for a specific user ID.
 */
export function subscribeWallet(ownerId: string, listener: Listener): () => void {
  evictOtherOwners(ownerId)

  let set = listeners.get(ownerId)
  if (!set) {
    set = new Set()
    listeners.set(ownerId, set)
  }
  set.add(listener)

  // Immediately notify listener of current state
  listener(getWalletState(ownerId))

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
 * Invalidates cached wallet data for an owner (or all) without triggering a network call.
 */
export function invalidateWallet(ownerId?: string): void {
  if (ownerId) {
    bumpEpoch(ownerId)
    cache.delete(ownerId)
    const existing = inFlight.get(ownerId)
    if (existing) {
      existing.controller.abort()
      inFlight.delete(ownerId)
    }
    notify(ownerId, { status: 'loading', data: null, errorMessage: '', displayRows: [] })
  } else {
    clearWalletCache()
  }
}

/**
 * Clears all wallet & ledger caches immediately (Contract C06 - prevent data leak between accounts).
 */
export function clearWalletCache(): void {
  const affectedOwners = new Set<string>([
    ...inFlight.keys(),
    ...cache.keys(),
    ...listeners.keys(),
  ])
  for (const [, req] of inFlight) {
    req.controller.abort()
  }
  inFlight.clear()
  cache.clear()
  for (const ownerId of affectedOwners) {
    bumpEpoch(ownerId)
    notify(ownerId, { status: 'empty', data: null, errorMessage: '', displayRows: [] })
  }
  for (const hook of clearHooks) {
    hook()
  }
  clearLedgerCache()
}

// Automatically purge all wallet caches when session expires in app runtime
if (typeof window !== 'undefined' || 'navigator' in globalThis) {
  void import('../../lib/api')
    .then(({ subscribeSessionExpired }) => {
      subscribeSessionExpired(() => {
        clearWalletCache()
      })
    })
    .catch(() => {})
}
