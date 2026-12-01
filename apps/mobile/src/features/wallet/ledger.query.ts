import { ApiError } from '@finvault/api-client'
import {
  adaptLedgerEntryToDetail,
  DEFAULT_LEDGER_LIMIT,
  describeLedgerError,
  fetchMyLedgerPage,
  mergeLedgerItems,
  type FetchLedgerDeps,
} from './ledger.adapter'
import type {
  LedgerBucketState,
  LedgerDetailViewModel,
  LedgerEntryDto,
  LedgerFilter,
  LedgerListStatus,
  LedgerPageDto,
} from './types'

export const DETAIL_LOOKUP_MAX_PAGES = 5

type BucketListener = (state: LedgerBucketState) => void

interface InFlightTask {
  promise: Promise<LedgerPageDto | null>
  controller: AbortController
  epoch: number
}

interface InternalBucket {
  status: LedgerListStatus
  items: LedgerEntryDto[]
  nextCursor: string | null
  exhaustedCursors: Set<string>
  loadingMore: boolean
  errorMessage: string
  loadMoreError: string
  epoch: number
  inFlightInitial: InFlightTask | null
  inFlightMore: InFlightTask | null
  listeners: Set<BucketListener>
}

interface OwnerLedgerStore {
  buckets: Record<LedgerFilter, InternalBucket>
}

const ALL_FILTERS: readonly LedgerFilter[] = ['all', 'in', 'out']
const stores = new Map<string, OwnerLedgerStore>()

function createEmptyBucket(): InternalBucket {
  return {
    status: 'idle',
    items: [],
    nextCursor: null,
    exhaustedCursors: new Set<string>(),
    loadingMore: false,
    errorMessage: '',
    loadMoreError: '',
    epoch: 0,
    inFlightInitial: null,
    inFlightMore: null,
    listeners: new Set<BucketListener>(),
  }
}

function getOrCreateOwnerStore(ownerId: string): OwnerLedgerStore {
  let store = stores.get(ownerId)
  if (!store) {
    store = {
      buckets: {
        all: createEmptyBucket(),
        in: createEmptyBucket(),
        out: createEmptyBucket(),
      },
    }
    stores.set(ownerId, store)
  }
  return store
}

function getOrCreateBucket(ownerId: string, filter: LedgerFilter): InternalBucket {
  return getOrCreateOwnerStore(ownerId).buckets[filter]
}

function snapshotBucket(bucket: InternalBucket): LedgerBucketState {
  return {
    status: bucket.status,
    items: [...bucket.items],
    nextCursor: bucket.nextCursor,
    loadingMore: bucket.loadingMore,
    errorMessage: bucket.errorMessage,
    loadMoreError: bucket.loadMoreError,
    epoch: bucket.epoch,
  }
}

function notifyBucket(bucket: InternalBucket): void {
  const snap = snapshotBucket(bucket)
  for (const listener of bucket.listeners) {
    listener(snap)
  }
}

function abortBucketRequests(bucket: InternalBucket): void {
  if (bucket.inFlightInitial) {
    bucket.inFlightInitial.controller.abort()
    bucket.inFlightInitial = null
  }
  if (bucket.inFlightMore) {
    bucket.inFlightMore.controller.abort()
    bucket.inFlightMore = null
  }
  bucket.loadingMore = false
}

function isWalletNotFoundError(error: unknown): boolean {
  return error instanceof ApiError && (error.code === 'WALLET_NOT_FOUND' || error.status === 404)
}

function isInvalidCursorError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 400 &&
    (error.code === 'INVALID_CURSOR' ||
      error.code === 'BAD_REQUEST' ||
      error.code === 'VALIDATION_ERROR' ||
      error.code === 'REQUEST_FAILED')
  )
}

function isAbortError(error: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) return true
  if (error && typeof error === 'object' && 'name' in error) {
    const name = (error as { name?: string }).name
    if (name === 'AbortError' || name === 'CanceledError') return true
  }
  return false
}

export interface LedgerQueryOptions {
  filter?: LedgerFilter
  limit?: number
  force?: boolean
  deps?: FetchLedgerDeps
}

/**
 * Reads a snapshot of the cached bucket state for (ownerId, filter).
 */
export function getLedgerBucketState(
  ownerId: string | null | undefined,
  filter: LedgerFilter = 'all'
): LedgerBucketState {
  if (!ownerId) {
    return {
      status: 'empty',
      items: [],
      nextCursor: null,
      loadingMore: false,
      errorMessage: '',
      loadMoreError: '',
      epoch: 0,
    }
  }
  const store = stores.get(ownerId)
  if (!store) {
    return {
      status: 'idle',
      items: [],
      nextCursor: null,
      loadingMore: false,
      errorMessage: '',
      loadMoreError: '',
      epoch: 0,
    }
  }
  return snapshotBucket(store.buckets[filter])
}

/**
 * Subscribes to updates on a specific (ownerId, filter) ledger bucket.
 */
export function subscribeLedgerBucket(
  ownerId: string,
  filter: LedgerFilter,
  listener: BucketListener
): () => void {
  const bucket = getOrCreateBucket(ownerId, filter)
  bucket.listeners.add(listener)
  listener(snapshotBucket(bucket))

  return () => {
    bucket.listeners.delete(listener)
  }
}

/**
 * Loads the first page of ledger entries for (ownerId, filter) with in-flight deduplication and epoch race guards.
 */
export function fetchLedgerInitial(
  ownerId: string,
  options?: LedgerQueryOptions
): Promise<LedgerPageDto | null> {
  if (!ownerId) {
    return Promise.reject(
      new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng tải lại.')
    )
  }

  const filter: LedgerFilter = options?.filter ?? 'all'
  const limit = options?.limit ?? DEFAULT_LEDGER_LIMIT
  const bucket = getOrCreateBucket(ownerId, filter)

  if (!options?.force && (bucket.status === 'success' || bucket.status === 'empty')) {
    return Promise.resolve({
      items: [...bucket.items],
      nextCursor: bucket.nextCursor,
    })
  }

  if (
    !options?.force &&
    bucket.inFlightInitial &&
    bucket.inFlightInitial.epoch === bucket.epoch
  ) {
    return bucket.inFlightInitial.promise
  }

  if (options?.force) {
    bucket.epoch += 1
    abortBucketRequests(bucket)
    bucket.items = []
    bucket.nextCursor = null
    bucket.exhaustedCursors.clear()
  }

  const capturedEpoch = bucket.epoch
  const controller = new AbortController()

  const isCurrent = (): boolean => {
    if (controller.signal.aborted) return false
    const currentStore = stores.get(ownerId)
    if (!currentStore || currentStore.buckets[filter] !== bucket) return false
    if (bucket.epoch !== capturedEpoch) return false
    if (options?.deps?.getOwnerId) {
      const liveOwner = options.deps.getOwnerId() || null
      if (liveOwner !== ownerId) return false
    }
    return true
  }

  bucket.status = 'loading'
  bucket.errorMessage = ''
  bucket.loadMoreError = ''
  bucket.loadingMore = false
  notifyBucket(bucket)

  const promise = (async (): Promise<LedgerPageDto | null> => {
    try {
      const page = await fetchMyLedgerPage(
        {
          expectedOwnerId: ownerId,
          limit,
          filter,
          signal: controller.signal,
        },
        options?.deps
      )

      if (!isCurrent()) {
        return null
      }

      bucket.items = [...page.items]
      bucket.nextCursor = page.nextCursor
      bucket.exhaustedCursors.clear()
      bucket.status = page.items.length > 0 ? 'success' : 'empty'
      bucket.errorMessage = ''
      bucket.loadMoreError = ''
      notifyBucket(bucket)
      return page
    } catch (error: unknown) {
      if (error instanceof ApiError && error.code === 'SESSION_CHANGED') {
        throw error
      }
      if (!isCurrent() || isAbortError(error, controller.signal)) {
        return null
      }

      if (isWalletNotFoundError(error)) {
        bucket.items = []
        bucket.nextCursor = null
        bucket.exhaustedCursors.clear()
        bucket.status = 'empty'
        bucket.errorMessage = ''
        bucket.loadMoreError = ''
        notifyBucket(bucket)
        return { items: [], nextCursor: null }
      }

      bucket.status = 'error'
      bucket.errorMessage = describeLedgerError(error)
      bucket.loadMoreError = ''
      notifyBucket(bucket)
      throw error
    } finally {
      if (bucket.inFlightInitial?.controller === controller) {
        bucket.inFlightInitial = null
      }
    }
  })()

  bucket.inFlightInitial = { promise, controller, epoch: capturedEpoch }
  return promise
}

/**
 * Loads the next cursor page for (ownerId, filter):
 * - Prevents duplicate calls while loadingMore, when nextCursor is null, or when cursor was already exhausted.
 * - Deduplicates items by id without re-sorting.
 * - Stops infinite loops if server returns the exact same cursor.
 * - On 400 invalid cursor, clears cursor and reloads from page 1 once.
 * - On other errors, preserves already loaded items and sets loadMoreError for retry.
 */
export function fetchLedgerMore(
  ownerId: string,
  options?: Omit<LedgerQueryOptions, 'force'>
): Promise<LedgerPageDto | null> {
  if (!ownerId) {
    return Promise.reject(
      new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng tải lại.')
    )
  }

  const filter: LedgerFilter = options?.filter ?? 'all'
  const limit = options?.limit ?? DEFAULT_LEDGER_LIMIT
  const bucket = getOrCreateBucket(ownerId, filter)

  if (bucket.loadingMore || bucket.inFlightMore) {
    return Promise.resolve(null)
  }

  if (bucket.status !== 'success' || !bucket.nextCursor) {
    return Promise.resolve(null)
  }

  const requestedCursor = bucket.nextCursor
  if (bucket.exhaustedCursors.has(requestedCursor)) {
    bucket.nextCursor = null
    notifyBucket(bucket)
    return Promise.resolve(null)
  }

  const capturedEpoch = bucket.epoch
  const controller = new AbortController()

  const isCurrent = (): boolean => {
    if (controller.signal.aborted) return false
    const currentStore = stores.get(ownerId)
    if (!currentStore || currentStore.buckets[filter] !== bucket) return false
    if (bucket.epoch !== capturedEpoch) return false
    if (options?.deps?.getOwnerId) {
      const liveOwner = options.deps.getOwnerId() || null
      if (liveOwner !== ownerId) return false
    }
    return true
  }

  bucket.loadingMore = true
  bucket.loadMoreError = ''
  notifyBucket(bucket)

  const promise = (async (): Promise<LedgerPageDto | null> => {
    try {
      const page = await fetchMyLedgerPage(
        {
          expectedOwnerId: ownerId,
          cursor: requestedCursor,
          limit,
          filter,
          signal: controller.signal,
        },
        options?.deps
      )

      if (!isCurrent()) {
        return null
      }

      bucket.items = mergeLedgerItems(bucket.items, page.items)
      bucket.exhaustedCursors.add(requestedCursor)

      if (
        !page.nextCursor ||
        page.nextCursor === requestedCursor ||
        bucket.exhaustedCursors.has(page.nextCursor)
      ) {
        bucket.nextCursor = null
      } else {
        bucket.nextCursor = page.nextCursor
      }

      bucket.loadingMore = false
      bucket.loadMoreError = ''
      bucket.status = bucket.items.length > 0 ? 'success' : 'empty'
      notifyBucket(bucket)
      return page
    } catch (error: unknown) {
      if (error instanceof ApiError && error.code === 'SESSION_CHANGED') {
        if (bucket.epoch === capturedEpoch) {
          bucket.loadingMore = false
        }
        throw error
      }

      if (!isCurrent() || isAbortError(error, controller.signal)) {
        return null
      }

      // 400 invalid/expired cursor -> clear cursor and reload page 1 exactly once
      if (isInvalidCursorError(error)) {
        bucket.inFlightMore = null
        bucket.epoch += 1
        const recoveryEpoch = bucket.epoch
        const recoveryController = new AbortController()
        bucket.items = []
        bucket.nextCursor = null
        bucket.exhaustedCursors.clear()
        bucket.loadingMore = false
        bucket.loadMoreError = ''
        bucket.errorMessage = ''
        bucket.status = 'loading'
        notifyBucket(bucket)

        try {
          const freshPage = await fetchMyLedgerPage(
            {
              expectedOwnerId: ownerId,
              limit,
              filter,
              signal: recoveryController.signal,
            },
            options?.deps
          )

          const stillRecoveryCurrent =
            !recoveryController.signal.aborted &&
            stores.get(ownerId)?.buckets[filter] === bucket &&
            bucket.epoch === recoveryEpoch &&
            (!options?.deps?.getOwnerId || (options.deps.getOwnerId() || null) === ownerId)

          if (!stillRecoveryCurrent) {
            return null
          }

          bucket.items = [...freshPage.items]
          bucket.nextCursor = freshPage.nextCursor
          bucket.status = freshPage.items.length > 0 ? 'success' : 'empty'
          bucket.errorMessage = ''
          bucket.loadMoreError = ''
          notifyBucket(bucket)
          return freshPage
        } catch (recoveryErr: unknown) {
          if (bucket.epoch === recoveryEpoch) {
            if (isWalletNotFoundError(recoveryErr)) {
              bucket.items = []
              bucket.nextCursor = null
              bucket.status = 'empty'
              bucket.errorMessage = ''
            } else {
              bucket.status = 'error'
              bucket.errorMessage = describeLedgerError(recoveryErr)
            }
            notifyBucket(bucket)
          }
          throw recoveryErr
        }
      }

      // Preserve existing loaded items and cursor so the user can retry "Xem thêm"
      bucket.loadingMore = false
      bucket.loadMoreError = describeLedgerError(error)
      notifyBucket(bucket)
      throw error
    } finally {
      if (bucket.inFlightMore?.controller === controller) {
        bucket.inFlightMore = null
      }
    }
  })()

  bucket.inFlightMore = { promise, controller, epoch: capturedEpoch }
  return promise
}

/**
 * Refreshes (ownerId, filter) from page 1: bumps epoch, aborts any in-flight initial/loadMore requests,
 * resets cursor, and replaces the item list with fresh data.
 */
export function refreshLedger(
  ownerId: string,
  options?: Omit<LedgerQueryOptions, 'force'>
): Promise<LedgerPageDto | null> {
  return fetchLedgerInitial(ownerId, {
    ...options,
    force: true,
  })
}

/**
 * Cancels in-flight requests and bumps epoch on the previous filter before loading the next filter (Contract C06).
 */
export function switchLedgerFilter(
  ownerId: string,
  previousFilter: LedgerFilter,
  nextFilter: LedgerFilter,
  options?: Omit<LedgerQueryOptions, 'filter' | 'force'>
): Promise<LedgerPageDto | null> {
  if (ownerId && previousFilter !== nextFilter) {
    const prevBucket = stores.get(ownerId)?.buckets[previousFilter]
    if (prevBucket) {
      prevBucket.epoch += 1
      abortBucketRequests(prevBucket)
      if (prevBucket.status === 'loading') {
        prevBucket.status = prevBucket.items.length > 0 ? 'success' : 'idle'
      }
      prevBucket.loadMoreError = ''
      notifyBucket(prevBucket)
    }
  }
  return fetchLedgerInitial(ownerId, {
    ...options,
    filter: nextFilter,
  })
}

/**
 * Synchronously searches all cached filter buckets ('all', 'in', 'out') belonging strictly to ownerId.
 */
export function findLedgerEntryById(
  ownerId: string | null | undefined,
  recordId: string | null | undefined
): LedgerEntryDto | null {
  if (!ownerId || typeof recordId !== 'string') return null
  const targetId = recordId.trim()
  if (!targetId) return null

  const store = stores.get(ownerId)
  if (!store) return null

  for (const filter of ALL_FILTERS) {
    const found = store.buckets[filter].items.find((entry) => entry.id === targetId)
    if (found) return found
  }
  return null
}

export interface LookupLedgerOptions {
  maxPages?: number
  limit?: number
  deps?: FetchLedgerDeps
  signal?: AbortSignal
}

/**
 * Resolves transaction detail by exact recordId (Contract C02 & C06):
 * 1. Searches all cached buckets ('all', 'in', 'out') of ownerId.
 * 2. If not found, loads up to maxPages (default DETAIL_LOOKUP_MAX_PAGES = 5) on the 'all' bucket.
 * 3. Returns empty (data = null) if missing or beyond maxPages, error (data = null) on failure.
 */
export async function lookupLedgerEntry(
  ownerId: string | null | undefined,
  recordId: string | null | undefined,
  options?: LookupLedgerOptions
): Promise<LedgerDetailViewModel> {
  const targetId = typeof recordId === 'string' ? recordId.trim() : ''
  if (!ownerId || !targetId) {
    return {
      status: 'empty',
      data: null,
      errorMessage: '',
    }
  }

  if (options?.deps?.getOwnerId) {
    const currentOwner = options.deps.getOwnerId() || null
    if (currentOwner !== ownerId) {
      return {
        status: 'error',
        data: null,
        errorMessage: 'Phiên đăng nhập đã thay đổi. Vui lòng tải lại.',
      }
    }
  }

  // Step 1: Search across all cached buckets of this exact ownerId
  const cachedEntry = findLedgerEntryById(ownerId, targetId)
  if (cachedEntry) {
    return {
      status: 'success',
      data: adaptLedgerEntryToDetail(cachedEntry),
      errorMessage: '',
    }
  }

  const maxPages = options?.maxPages ?? DETAIL_LOOKUP_MAX_PAGES
  if (maxPages <= 0) {
    return {
      status: 'empty',
      data: null,
      errorMessage: '',
    }
  }

  let pagesFetched = 0

  try {
    const allBucket = getOrCreateBucket(ownerId, 'all')

    // Step 2a: Ensure page 1 of 'all' is loaded if not yet loaded
    if (
      allBucket.status === 'idle' ||
      allBucket.status === 'error' ||
      allBucket.status === 'loading'
    ) {
      if (options?.signal?.aborted) {
        return { status: 'loading', data: null, errorMessage: '' }
      }

      await fetchLedgerInitial(ownerId, {
        filter: 'all',
        limit: options?.limit,
        force: allBucket.status === 'error',
        deps: options?.deps,
      })
      pagesFetched += 1

      if (options?.deps?.getOwnerId && (options.deps.getOwnerId() || null) !== ownerId) {
        return {
          status: 'error',
          data: null,
          errorMessage: 'Phiên đăng nhập đã thay đổi. Vui lòng tải lại.',
        }
      }

      const afterInitial = findLedgerEntryById(ownerId, targetId)
      if (afterInitial) {
        return {
          status: 'success',
          data: adaptLedgerEntryToDetail(afterInitial),
          errorMessage: '',
        }
      }
    }

    // Step 2b: Sequentially fetch subsequent cursor pages up to maxPages
    while (pagesFetched < maxPages) {
      if (options?.signal?.aborted) {
        return { status: 'loading', data: null, errorMessage: '' }
      }

      const currentAllBucket = stores.get(ownerId)?.buckets.all
      if (
        !currentAllBucket ||
        currentAllBucket.status !== 'success' ||
        !currentAllBucket.nextCursor
      ) {
        break
      }

      const page = await fetchLedgerMore(ownerId, {
        filter: 'all',
        limit: options?.limit,
        deps: options?.deps,
      })
      pagesFetched += 1

      if (options?.deps?.getOwnerId && (options.deps.getOwnerId() || null) !== ownerId) {
        return {
          status: 'error',
          data: null,
          errorMessage: 'Phiên đăng nhập đã thay đổi. Vui lòng tải lại.',
        }
      }

      const found = findLedgerEntryById(ownerId, targetId)
      if (found) {
        return {
          status: 'success',
          data: adaptLedgerEntryToDetail(found),
          errorMessage: '',
        }
      }

      if (!page) {
        break
      }
    }

    // Step 3: Exhausted cursor or reached maxPages limit without finding recordId
    return {
      status: 'empty',
      data: null,
      errorMessage: '',
    }
  } catch (error: unknown) {
    if (options?.signal?.aborted) {
      return { status: 'loading', data: null, errorMessage: '' }
    }
    if (isWalletNotFoundError(error)) {
      return {
        status: 'empty',
        data: null,
        errorMessage: '',
      }
    }
    return {
      status: 'error',
      data: null,
      errorMessage: describeLedgerError(error),
    }
  }
}

/**
 * Invalidates cached ledger buckets for an owner so the next read/filter switch reloads from server.
 * When keepSubscribedActive is true, buckets with active UI listeners are kept intact for immediate refresh.
 */
export function invalidateOwnerLedgerBuckets(
  ownerId: string,
  options?: { keepSubscribedActive?: boolean }
): void {
  const store = stores.get(ownerId)
  if (!store) return

  for (const filter of ALL_FILTERS) {
    const bucket = store.buckets[filter]
    if (options?.keepSubscribedActive && bucket.listeners.size > 0) {
      continue
    }
    bucket.epoch += 1
    abortBucketRequests(bucket)
    bucket.items = []
    bucket.nextCursor = null
    bucket.exhaustedCursors.clear()
    bucket.status = 'idle'
    bucket.errorMessage = ''
    bucket.loadMoreError = ''
    notifyBucket(bucket)
  }
}

/**
 * Invalidates unsubscribed sibling filter buckets and refreshes all subscribed buckets
 * (or 'all' if no bucket currently has active listeners). Returns true if every refreshed bucket succeeded.
 */
export async function refreshSubscribedLedgerBuckets(
  ownerId: string,
  options?: { limit?: number; deps?: FetchLedgerDeps }
): Promise<boolean> {
  if (!ownerId) return false

  invalidateOwnerLedgerBuckets(ownerId, { keepSubscribedActive: true })

  const store = stores.get(ownerId)
  const activeFilters: LedgerFilter[] = []
  if (store) {
    for (const filter of ALL_FILTERS) {
      if (store.buckets[filter].listeners.size > 0) {
        activeFilters.push(filter)
      }
    }
  }

  const targets: readonly LedgerFilter[] = activeFilters.length > 0 ? activeFilters : ['all']
  const outcomes = await Promise.all(
    targets.map((filter) => refreshLedger(ownerId, { ...options, filter }))
  )

  return outcomes.every((page) => page !== null)
}

/**
 * Immediately aborts in-flight requests, increments epochs, and clears ledger RAM cache
 * for a single ownerId or across all accounts (Contract C06).
 */
export function clearLedgerCache(ownerId?: string): void {
  if (ownerId) {
    const store = stores.get(ownerId)
    if (!store) return
    for (const filter of ALL_FILTERS) {
      const bucket = store.buckets[filter]
      bucket.epoch += 1
      abortBucketRequests(bucket)
      bucket.items = []
      bucket.nextCursor = null
      bucket.exhaustedCursors.clear()
      bucket.status = 'idle'
      bucket.errorMessage = ''
      bucket.loadMoreError = ''
      notifyBucket(bucket)
    }
    stores.delete(ownerId)
    return
  }

  for (const [, store] of stores) {
    for (const filter of ALL_FILTERS) {
      const bucket = store.buckets[filter]
      bucket.epoch += 1
      abortBucketRequests(bucket)
      bucket.items = []
      bucket.nextCursor = null
      bucket.exhaustedCursors.clear()
      bucket.status = 'idle'
      bucket.errorMessage = ''
      bucket.loadMoreError = ''
      notifyBucket(bucket)
    }
  }
  stores.clear()
}
