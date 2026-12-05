import type { FetchLedgerDeps } from './ledger.adapter'
import {
  clearLedgerCache,
  invalidateOwnerLedgerBuckets,
  refreshSubscribedLedgerBuckets,
} from './ledger.query'
import {
  clearWalletCache,
  hasWalletInRam,
  invalidateWallet,
  refreshWallet,
  registerWalletCacheClearHook,
  type WalletQueryDeps,
} from './wallet.query'
import type {
  WalletSyncReason,
  WalletSyncRequest,
  WalletSyncResult,
  WalletSyncScope,
} from './types'

export interface WalletSyncOptions {
  walletDeps?: WalletQueryDeps
  ledgerDeps?: FetchLedgerDeps
  now?: () => number
}

type SyncListener = (event: WalletSyncResult) => void

interface PendingSyncPayload {
  reason: WalletSyncReason
  scope: WalletSyncScope
  options?: WalletSyncOptions
}

interface OwnerSyncState {
  running: boolean
  epoch: number
  currentPromise: Promise<WalletSyncResult> | null
  pending: PendingSyncPayload | null
  pendingWaiters: Array<(result: WalletSyncResult) => void>
}

const syncStates = new Map<string, OwnerSyncState>()
const syncListeners = new Map<string, Set<SyncListener>>()

registerWalletCacheClearHook(() => {
  for (const [, state] of syncStates) {
    state.epoch += 1
    state.running = false
    state.currentPromise = null
    state.pending = null
    state.pendingWaiters = []
  }
  syncStates.clear()
})

const defaultClock = (): number => Date.now()

/**
 * Resolves the canonical sync scope from a WalletSyncRequest according to K08 contract:
 * - Explicit request.scope always wins.
 * - 'hold' | 'release' | 'kyc' -> 'wallet-only' (no ledger GET).
 * - 'topup' | 'cashout' | 'p2p' | 'merchant' | 'utility' | 'refund' | 'manual' -> 'wallet-and-ledger'.
 */
export function resolveWalletSyncScope(request: WalletSyncRequest): WalletSyncScope {
  if (request.scope) {
    return request.scope
  }
  if (request.reason === 'hold' || request.reason === 'release' || request.reason === 'kyc') {
    return 'wallet-only'
  }
  return 'wallet-and-ledger'
}

function getOrCreateSyncState(ownerId: string): OwnerSyncState {
  let state = syncStates.get(ownerId)
  if (!state) {
    state = {
      running: false,
      epoch: 0,
      currentPromise: null,
      pending: null,
      pendingWaiters: [],
    }
    syncStates.set(ownerId, state)
  }
  return state
}

function emitSyncEvent(ownerId: string, event: WalletSyncResult): void {
  const set = syncListeners.get(ownerId)
  if (!set) return
  for (const listener of set) {
    listener(event)
  }
}

function abortOtherOwnerSyncs(activeOwnerId: string): void {
  for (const [ownerId, state] of syncStates) {
    if (ownerId !== activeOwnerId) {
      state.epoch += 1
      state.running = false
      state.currentPromise = null
      state.pending = null
      state.pendingWaiters = []
      syncStates.delete(ownerId)
    }
  }
}

async function executeSingleSyncPass(
  ownerId: string,
  reason: WalletSyncReason,
  scope: WalletSyncScope,
  capturedEpoch: number,
  state: OwnerSyncState,
  options?: WalletSyncOptions
): Promise<{ result: WalletSyncResult; stillValid: boolean }> {
  const nowFn = options?.now ?? options?.walletDeps?.now ?? defaultClock
  const getOwnerId = options?.walletDeps?.getOwnerId ?? options?.ledgerDeps?.getOwnerId

  const isStillValid = (): boolean => {
    if (syncStates.get(ownerId) !== state) return false
    if (state.epoch !== capturedEpoch) return false
    if (getOwnerId && (getOwnerId() || null) !== ownerId) return false
    return true
  }

  let walletSynced = false
  let ledgerSynced = scope === 'wallet-only'

  const walletTask = refreshWallet(ownerId, { deps: options?.walletDeps })
    .then(() => {
      walletSynced = true
    })
    .catch(() => {
      walletSynced = false
    })

  const ledgerTask =
    scope === 'wallet-and-ledger'
      ? refreshSubscribedLedgerBuckets(ownerId, { deps: options?.ledgerDeps })
          .then((ok) => {
            ledgerSynced = ok
          })
          .catch(() => {
            ledgerSynced = false
          })
      : Promise.resolve()

  await Promise.all([walletTask, ledgerTask])

  const stillValid = isStillValid()
  const hadPreservedCache = hasWalletInRam(ownerId)
  const result: WalletSyncResult = {
    ownerId,
    reason,
    scope,
    walletSynced: stillValid && walletSynced,
    ledgerSynced: stillValid && ledgerSynced,
    stalePreserved: stillValid && (!walletSynced || !ledgerSynced) && hadPreservedCache,
    syncedAt: nowFn(),
  }

  return { result, stillValid }
}

/**
 * Unified cross-feature balance & ledger sync signal (Contract C06, C09, A8):
 * - Single entry point for payment (Khoa), funding/qr (Hữu), utilities/notifications (Nguyên).
 * - Never throws into caller screens; preserves valid cache on network/A8 failure.
 * - Coalesces overlapping calls via idle -> running -> running+pending (at most 1 trailing pass,
 *   upgrading scope to 'wallet-and-ledger' if any queued caller requires ledger refresh).
 */
export function syncWalletAfterOrder(
  ownerId: string,
  request: WalletSyncRequest,
  options?: WalletSyncOptions
): Promise<WalletSyncResult> {
  const nowFn = options?.now ?? options?.walletDeps?.now ?? defaultClock
  const scope = resolveWalletSyncScope(request)

  if (!ownerId) {
    return Promise.resolve({
      ownerId: '',
      reason: request.reason,
      scope,
      walletSynced: false,
      ledgerSynced: false,
      stalePreserved: false,
      syncedAt: nowFn(),
    })
  }

  abortOtherOwnerSyncs(ownerId)
  const state = getOrCreateSyncState(ownerId)

  // State: running -> transition to running+pending (at most 1 trailing pass, upgrading scope if needed)
  if (state.running && state.currentPromise) {
    const mergedScope: WalletSyncScope =
      state.pending?.scope === 'wallet-and-ledger' || scope === 'wallet-and-ledger'
        ? 'wallet-and-ledger'
        : 'wallet-only'

    state.pending = {
      reason: request.reason,
      scope: mergedScope,
      options: options ?? state.pending?.options,
    }

    return new Promise<WalletSyncResult>((resolve) => {
      state.pendingWaiters.push(resolve)
    })
  }

  // State: idle -> running
  state.running = true
  state.epoch += 1
  const capturedEpoch = state.epoch

  const runLoop = async (): Promise<WalletSyncResult> => {
    let activeReason = request.reason
    let activeScope = scope
    let activeOptions = options
    let lastResult: WalletSyncResult = {
      ownerId,
      reason: activeReason,
      scope: activeScope,
      walletSynced: false,
      ledgerSynced: false,
      stalePreserved: false,
      syncedAt: nowFn(),
    }

    try {
      while (true) {
        const { result, stillValid } = await executeSingleSyncPass(
          ownerId,
          activeReason,
          activeScope,
          capturedEpoch,
          state,
          activeOptions
        )
        lastResult = result

        if (!stillValid) {
          break
        }

        if (state.pending) {
          const next = state.pending
          state.pending = null
          activeReason = next.reason
          activeScope = next.scope
          activeOptions = next.options ?? activeOptions
          continue
        }

        emitSyncEvent(ownerId, lastResult)
        break
      }
    } finally {
      if (syncStates.get(ownerId) === state && state.epoch === capturedEpoch) {
        state.running = false
        state.currentPromise = null
        const waiters = state.pendingWaiters.splice(0, state.pendingWaiters.length)
        for (const resolveWaiter of waiters) {
          resolveWaiter(lastResult)
        }
      }
    }

    return lastResult
  }

  const promise = runLoop()
  state.currentPromise = promise
  return promise
}

/**
 * Invalidates both wallet overview cache and all ledger filter buckets without firing network calls.
 * Next read or filter switch reloads fresh data from server.
 */
export function invalidateWalletAndLedger(ownerId?: string): void {
  if (ownerId) {
    const state = syncStates.get(ownerId)
    if (state) {
      state.epoch += 1
      state.running = false
      state.currentPromise = null
      state.pending = null
      state.pendingWaiters = []
      syncStates.delete(ownerId)
    }
    invalidateWallet(ownerId)
    invalidateOwnerLedgerBuckets(ownerId, { keepSubscribedActive: false })
    return
  }

  for (const [, state] of syncStates) {
    state.epoch += 1
    state.running = false
    state.currentPromise = null
    state.pending = null
    state.pendingWaiters = []
  }
  syncStates.clear()
  clearWalletCache()
  clearLedgerCache()
}

/**
 * Subscribes to completed WalletSyncResult events for ownerId.
 */
export function subscribeWalletSync(
  ownerId: string,
  listener: SyncListener
): () => void {
  let set = syncListeners.get(ownerId)
  if (!set) {
    set = new Set<SyncListener>()
    syncListeners.set(ownerId, set)
  }
  set.add(listener)

  return () => {
    const currentSet = syncListeners.get(ownerId)
    if (currentSet) {
      currentSet.delete(listener)
      if (currentSet.size === 0) {
        syncListeners.delete(ownerId)
      }
    }
  }
}
