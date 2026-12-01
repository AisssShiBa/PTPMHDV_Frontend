import { computeWalletOverviewState, fetchMyWalletOverview } from './wallet.adapter'
import { clearLedgerCache } from './ledger.query'
import type { WalletOverviewData, WalletOverviewState } from './types'

type Listener = (state: WalletOverviewState) => void

const cache = new Map<string, WalletOverviewData>()
const inFlight = new Map<string, { promise: Promise<WalletOverviewData>; controller: AbortController }>()
const listeners = new Map<string, Set<Listener>>()

function notify(ownerId: string, state: WalletOverviewState) {
  const set = listeners.get(ownerId)
  if (set) {
    for (const listener of set) {
      listener(state)
    }
  }
}

/**
 * Returns the cached state for an owner if present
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
    return computeWalletOverviewState(
      {
        id: Number(cached.walletId) || 1,
        userId: cached.userId,
        balance: cached.balance,
        heldBalance: cached.heldBalance,
        availableBalance: cached.availableBalance,
        currency: cached.currency,
        status: cached.status,
        kycTier: cached.kycTier,
        dailyLimit: cached.limits.dailyLimit ?? undefined,
        dailyUsed: cached.limits.dailyUsed ?? undefined,
        monthlyLimit: cached.limits.monthlyLimit ?? undefined,
        monthlyUsed: cached.limits.monthlyUsed ?? undefined,
        updatedAt: cached.updatedAt,
      },
      null,
      false
    )
  }

  return {
    status: 'loading',
    data: null,
    errorMessage: '',
    displayRows: [],
  }
}

/**
 * Fetches wallet overview with in-flight deduplication and C06 isolation
 */
export async function fetchWallet(
  ownerId: string,
  options?: { force?: boolean }
): Promise<WalletOverviewData> {
  if (!ownerId) {
    throw new Error('Owner ID is required to fetch wallet')
  }

  // Return cached copy if not forced
  if (!options?.force) {
    const cached = cache.get(ownerId)
    if (cached) return cached
  }

  // Deduplicate in-flight requests for the same owner
  const existing = inFlight.get(ownerId)
  if (existing) {
    return existing.promise
  }

  const controller = new AbortController()
  const promise = (async () => {
    try {
      notify(ownerId, { status: 'loading', data: cache.get(ownerId) ?? null, errorMessage: '', displayRows: [] })
      const data = await fetchMyWalletOverview(ownerId, controller.signal)
      cache.set(ownerId, data)
      const state = computeWalletOverviewState(
        {
          id: Number(data.walletId) || 1,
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
      notify(ownerId, state)
      return data
    } catch (error) {
      const state = computeWalletOverviewState(null, error, false)
      notify(ownerId, state)
      throw error
    } finally {
      inFlight.delete(ownerId)
    }
  })()

  inFlight.set(ownerId, { promise, controller })
  return promise
}

/**
 * Forces refetch of wallet data from server
 */
export function refreshWallet(ownerId: string): Promise<WalletOverviewData> {
  return fetchWallet(ownerId, { force: true })
}

/**
 * Subscribes a callback to state changes for a specific user ID
 */
export function subscribeWallet(ownerId: string, listener: Listener): () => void {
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
 * Invalidate cached wallet data for an owner (or all)
 */
export function invalidateWallet(ownerId?: string): void {
  if (ownerId) {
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
 * Clears all wallet cache immediately (Contract C06 - prevent data leak between accounts)
 */
export function clearWalletCache(): void {
  for (const [, req] of inFlight) {
    req.controller.abort()
  }
  inFlight.clear()
  cache.clear()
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
