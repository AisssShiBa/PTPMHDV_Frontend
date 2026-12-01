import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { mobileSessionStore } from '../../lib/api'
import { useFeatureScaffold, type FeatureScaffoldModel } from '../../lib/featureScaffold'
import { formatVnd } from '../../lib/money'
import { walletFixture, walletPages, walletUi } from './fixtures'
import {
  adaptLedgerEntryToDetail,
  computeLedgerHistoryViewModel,
  sanitizeLedgerFilter,
} from './ledger.adapter'
import {
  clearLedgerCache,
  fetchLedgerInitial,
  fetchLedgerMore,
  findLedgerEntryById,
  getLedgerBucketState,
  lookupLedgerEntry,
  refreshLedger,
  subscribeLedgerBucket,
  switchLedgerFilter,
} from './ledger.query'
import {
  clearWalletCache,
  fetchWallet,
  getWalletState,
  refreshWallet,
  subscribeWallet,
} from './wallet.query'
import type {
  WalletHistoryFilter,
  WalletHistoryGroup,
  WalletHistoryItem,
  WalletHistoryProps,
} from './WalletHistory'
import type {
  WalletTransactionDetailData,
  WalletTransactionDetailProps,
} from './WalletTransactionDetail'
import type {
  LedgerDetailViewModel,
  WalletLimitSummary,
  WalletOverviewData,
  WalletPreviewEntry,
  WalletView,
} from './types'

export interface WalletPreviewOptions {
  mode?: 'auto' | 'preview' | 'live'
  ownerId?: string | null
}

export type WalletPreviewModel = Omit<FeatureScaffoldModel, 'source'> & {
  source: 'fixture' | 'api'
  ui: typeof walletUi
  history: WalletHistoryProps
  detail: WalletTransactionDetailProps
  wallet?: WalletOverviewData | null
  limits?: WalletLimitSummary | null
  refreshing?: boolean
  onRefresh?: () => Promise<void> | void
  errorMessage?: string
}

export function useWalletPreview(
  view: WalletView,
  recordId?: string,
  options?: WalletPreviewOptions
): WalletPreviewModel {
  const previewModel = useFeatureScaffold(walletPages, view)
  const sessionOwnerId = mobileSessionStore.getUserId() || null
  const activeOwnerId = options?.ownerId !== undefined ? options.ownerId : sessionOwnerId

  const isLive =
    options?.mode === 'live' ||
    !__DEV__ ||
    (options?.mode !== 'preview' && Boolean(activeOwnerId))

  const prevOwnerRef = useRef<string | null>(activeOwnerId)
  const [, bumpStoreTick] = useReducer((count: number) => count + 1, 0)

  const [refreshing, setRefreshing] = useState(false)
  const [queryState, setQueryState] = useState<{ ownerId: string | null; value: string }>({
    ownerId: activeOwnerId,
    value: '',
  })
  const [filterState, setFilterState] = useState<{
    ownerId: string | null
    value: WalletHistoryFilter
  }>({
    ownerId: activeOwnerId,
    value: 'all',
  })

  const query = queryState.ownerId === activeOwnerId ? queryState.value : ''
  const filter: WalletHistoryFilter =
    filterState.ownerId === activeOwnerId ? filterState.value : 'all'
  const ledgerFilter = sanitizeLedgerFilter(filter)

  const [detailRetryTick, setDetailRetryTick] = useState(0)
  const [asyncDetailResult, setAsyncDetailResult] = useState<{
    key: string
    vm: LedgerDetailViewModel
  } | null>(null)

  const setQuery = useCallback(
    (nextQuery: string) => {
      setQueryState({ ownerId: activeOwnerId, value: nextQuery })
    },
    [activeOwnerId]
  )

  const setFilter = useCallback(
    (nextFilter: WalletHistoryFilter) => {
      setFilterState({ ownerId: activeOwnerId, value: nextFilter })
    },
    [activeOwnerId]
  )

  // Contract C06: Immediately purge external RAM caches when session owner changes or logs out
  useEffect(() => {
    const previousOwner = prevOwnerRef.current
    if (previousOwner && previousOwner !== activeOwnerId) {
      if (!activeOwnerId) {
        clearWalletCache()
      } else {
        clearLedgerCache(previousOwner)
      }
    }
    prevOwnerRef.current = activeOwnerId
  }, [activeOwnerId])

  // Wallet balance & limits subscription (K02)
  useEffect(() => {
    if (!isLive || !activeOwnerId) {
      return
    }

    let mounted = false
    const unsubscribe = subscribeWallet(activeOwnerId, () => {
      if (mounted) bumpStoreTick()
    })
    mounted = true
    void fetchWallet(activeOwnerId).catch(() => {})

    return () => {
      mounted = false
      unsubscribe()
    }
  }, [isLive, activeOwnerId])

  // Live ledger subscription for overview (recent transactions) and history screen (K03)
  useEffect(() => {
    if (!isLive || !activeOwnerId || (view !== 'overview' && view !== 'history')) {
      return
    }

    let mounted = false
    const unsubscribe = subscribeLedgerBucket(activeOwnerId, ledgerFilter, () => {
      if (mounted) bumpStoreTick()
    })
    mounted = true
    void fetchLedgerInitial(activeOwnerId, { filter: ledgerFilter }).catch(() => {})

    return () => {
      mounted = false
      unsubscribe()
    }
  }, [isLive, activeOwnerId, view, ledgerFilter])

  const targetRecordId = typeof recordId === 'string' ? recordId.trim() : ''
  const detailLookupKey = `${activeOwnerId ?? ''}:${targetRecordId}:${detailRetryTick}`

  // Live transaction detail lookup with automatic bounded pagination (K03)
  useEffect(() => {
    if (!isLive || view !== 'detail' || !activeOwnerId || !targetRecordId) {
      return
    }

    if (findLedgerEntryById(activeOwnerId, targetRecordId)) {
      return
    }

    const controller = new AbortController()
    void lookupLedgerEntry(activeOwnerId, targetRecordId, {
      signal: controller.signal,
    }).then((resolved) => {
      if (!controller.signal.aborted) {
        setAsyncDetailResult({ key: detailLookupKey, vm: resolved })
      }
    })

    return () => {
      controller.abort()
    }
  }, [isLive, view, activeOwnerId, targetRecordId, detailLookupKey])

  const handleRefresh = useCallback(async () => {
    if (!activeOwnerId) return
    setRefreshing(true)
    try {
      await Promise.allSettled([
        refreshWallet(activeOwnerId),
        refreshLedger(activeOwnerId, { filter: ledgerFilter }),
      ])
    } finally {
      setRefreshing(false)
    }
  }, [activeOwnerId, ledgerFilter])

  const handleHistoryRefresh = useCallback(async () => {
    if (!activeOwnerId) return
    setRefreshing(true)
    try {
      await refreshLedger(activeOwnerId, { filter: ledgerFilter })
    } catch {
      // Error state is propagated through ledger bucket subscribers
    } finally {
      setRefreshing(false)
    }
  }, [activeOwnerId, ledgerFilter])

  const handleLoadMore = useCallback(() => {
    if (!activeOwnerId) return
    void fetchLedgerMore(activeOwnerId, { filter: ledgerFilter }).catch(() => {})
  }, [activeOwnerId, ledgerFilter])

  const handleFilterChange = useCallback(
    (next: WalletHistoryFilter) => {
      if (next === 'pending') return
      const nextLedgerFilter = sanitizeLedgerFilter(next)
      if (isLive && activeOwnerId && nextLedgerFilter !== ledgerFilter) {
        void switchLedgerFilter(activeOwnerId, ledgerFilter, nextLedgerFilter).catch(() => {})
      }
      setFilter(next)
    },
    [isLive, activeOwnerId, ledgerFilter, setFilter]
  )

  const handleResetFilters = useCallback(() => {
    setQuery('')
    if (isLive && activeOwnerId && ledgerFilter !== 'all') {
      void switchLedgerFilter(activeOwnerId, ledgerFilter, 'all').catch(() => {})
    }
    setFilter('all')
  }, [isLive, activeOwnerId, ledgerFilter, setFilter, setQuery])

  const handleDetailRetry = useCallback(() => {
    setDetailRetryTick((count) => count + 1)
  }, [])

  // --- 1. PREVIEW MODE (When not logged in or in preview catalog) ---
  if (!isLive) {
    const entries = walletFixture.ledger.entries
    const matching = entries.filter((entry) => matchesPreviewEntry(entry, query, filter))
    const status =
      previewModel.status !== 'success'
        ? previewModel.status
        : entries.length === 0
          ? 'empty'
          : matching.length === 0
            ? 'no-results'
            : 'success'
    const selected =
      view === 'detail' && recordId ? entries.find((entry) => entry.id === recordId) : undefined
    const detailStatus =
      previewModel.status !== 'success' ? previewModel.status : selected ? 'success' : 'empty'

    return {
      ...previewModel,
      ui: walletUi,
      wallet: null,
      limits: null,
      refreshing: false,
      errorMessage: '',
      onRefresh: () => previewModel.setStatus('success'),
      detail: {
        status: detailStatus,
        data: detailStatus === 'success' && selected ? toPreviewTransactionDetail(selected) : null,
        preview: true,
        onRetry: () => previewModel.setStatus('success'),
      },
      history: {
        groups: status === 'success' ? groupPreviewEntries(matching) : [],
        status,
        query,
        filter,
        pendingAvailable: false,
        preview: true,
        hasMore: false,
        loadingMore: false,
        onQueryChange: setQuery,
        onFilterChange: (next) => {
          if (next !== 'pending') setFilter(next)
        },
        onResetFilters: () => {
          setQuery('')
          setFilter('all')
        },
        onRefresh: () => previewModel.setStatus('success'),
      },
    }
  }

  // --- 2. LIVE API MODE (Authenticated Real Backend) ---
  const walletState = getWalletState(activeOwnerId)
  const ledgerBucket =
    activeOwnerId && (view === 'overview' || view === 'history')
      ? getLedgerBucketState(activeOwnerId, ledgerFilter)
      : getLedgerBucketState(null, 'all')

  let detailState: LedgerDetailViewModel
  if (view !== 'detail' || !activeOwnerId || !targetRecordId) {
    detailState = { status: 'empty', data: null, errorMessage: '' }
  } else {
    const cachedEntry = findLedgerEntryById(activeOwnerId, targetRecordId)
    if (cachedEntry) {
      detailState = {
        status: 'success',
        data: adaptLedgerEntryToDetail(cachedEntry),
        errorMessage: '',
      }
    } else if (asyncDetailResult && asyncDetailResult.key === detailLookupKey) {
      detailState = asyncDetailResult.vm
    } else {
      detailState = { status: 'loading', data: null, errorMessage: '' }
    }
  }

  const liveRows = walletState.data
    ? [
        { label: 'Số dư khả dụng', value: formatVnd(walletState.data.availableBalance) },
        { label: 'Tiền đang giữ', value: formatVnd(walletState.data.heldBalance) },
        { label: 'KYC', value: `Cấp ${walletState.data.kycTier}` },
      ]
    : []

  const livePage = {
    ...previewModel.page,
    rows: liveRows,
  }

  const historyVm = computeLedgerHistoryViewModel({
    items: ledgerBucket.items,
    status: ledgerBucket.status,
    hasMore: Boolean(ledgerBucket.nextCursor),
    loadingMore: ledgerBucket.loadingMore,
    errorMessage: ledgerBucket.errorMessage,
    loadMoreError: ledgerBucket.loadMoreError,
    query,
    filter,
  })

  return {
    source: 'api' as const,
    page: livePage,
    status: walletState.status,
    setStatus: () => {},
    draft: previewModel.draft,
    setField: previewModel.setField,
    ui: {
      greeting: 'Xin chào',
      initial: 'V',
      subtitle: 'Ví FinVault cá nhân',
    },
    wallet: walletState.data,
    limits: walletState.data?.limits ?? null,
    refreshing,
    errorMessage: walletState.errorMessage,
    onRefresh: handleRefresh,
    detail: {
      status: detailState.status,
      data: detailState.data,
      errorMessage: detailState.errorMessage,
      preview: false,
      onRetry: handleDetailRetry,
    },
    history: {
      groups: historyVm.groups,
      status: historyVm.status,
      query,
      filter,
      pendingAvailable: false,
      preview: false,
      hasMore: historyVm.hasMore,
      loadingMore: historyVm.loadingMore,
      errorMessage: historyVm.errorMessage,
      loadMoreError: historyVm.loadMoreError,
      searchLimitedToLoaded: historyVm.searchLimitedToLoaded,
      onQueryChange: setQuery,
      onFilterChange: handleFilterChange,
      onResetFilters: handleResetFilters,
      onRefresh: handleHistoryRefresh,
      onLoadMore: handleLoadMore,
    },
  }
}

function toPreviewTransactionDetail(entry: WalletPreviewEntry): WalletTransactionDetailData {
  const date = previewEntryDate(entry.createdAt)
  const incoming = isPreviewIncoming(entry)
  return {
    title: entry.description?.trim() || entry.type,
    amountLabel: `${incoming ? '+' : '−'}${formatVnd(entry.amount)}`,
    flow: incoming ? 'in' : 'out',
    statusLabel: 'Đã ghi sổ',
    statusTone: 'neutral',
    transactionId: entry.id,
    timeLabel: [date.time, date.label].filter(Boolean).join(' · '),
    typeLabel: entry.type === 'P2P' ? 'Chuyển tiền cá nhân' : entry.type,
    counterparty: entry.counterpartMasked
      ? { label: 'Đối tác', name: entry.counterpartMasked }
      : undefined,
    balanceAfterLabel: entry.balanceAfter ? formatVnd(entry.balanceAfter) : undefined,
  }
}

function normalizePreviewSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .trim()
}

function isPreviewIncoming(entry: WalletPreviewEntry): boolean {
  return entry.direction === 'IN' || entry.direction === 'CREDIT'
}

function matchesPreviewEntry(
  entry: WalletPreviewEntry,
  query: string,
  filter: WalletHistoryFilter
): boolean {
  if (filter === 'pending') return false
  if (filter === 'in' && !isPreviewIncoming(entry)) return false
  if (filter === 'out' && isPreviewIncoming(entry)) return false
  const text = [
    entry.description,
    entry.counterpartMasked,
    entry.id,
    entry.referenceId,
    entry.type,
  ]
    .filter(Boolean)
    .join(' ')
  return normalizePreviewSearch(text).includes(normalizePreviewSearch(query))
}

function previewEntryDate(createdAt: string): { id: string; label: string; time: string } {
  const local = new Date(new Date(createdAt).getTime() + 7 * 60 * 60 * 1000)
  if (!Number.isFinite(local.getTime())) {
    return { id: 'unknown-date', label: 'Chưa có ngày giao dịch', time: '' }
  }
  const iso = local.toISOString()
  const [year, month, day] = iso.slice(0, 10).split('-')
  return { id: iso.slice(0, 10), label: `${day}/${month}/${year}`, time: iso.slice(11, 16) }
}

function groupPreviewEntries(entries: readonly WalletPreviewEntry[]): WalletHistoryGroup[] {
  const groups = new Map<string, WalletHistoryGroup>()
  for (const entry of entries) {
    const date = previewEntryDate(entry.createdAt)
    const incoming = isPreviewIncoming(entry)
    const item: WalletHistoryItem = {
      id: entry.id,
      title: entry.description?.trim() || entry.type,
      detail: [date.time, date.label, entry.counterpartMasked].filter(Boolean).join(' · '),
      amountLabel: `${incoming ? '+' : '−'}${formatVnd(entry.amount)}`,
      flow: incoming ? 'in' : 'out',
      statusLabel: 'Đã ghi sổ',
      statusTone: 'neutral',
    }
    const group = groups.get(date.id)
    groups.set(date.id, {
      id: date.id,
      title: date.label,
      items: [...(group?.items ?? []), item],
    })
  }
  return [...groups.values()]
}
