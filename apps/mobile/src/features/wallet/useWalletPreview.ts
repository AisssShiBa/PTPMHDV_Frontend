import { useCallback, useEffect, useState } from 'react'
import type { LedgerEntry } from '@finvault/api-client'
import { mobileSessionStore } from '../../lib/api'
import { useFeatureScaffold, type FeatureScaffoldModel } from '../../lib/featureScaffold'
import { formatVnd } from '../../lib/money'
import { walletFixture, walletPages, walletUi } from './fixtures'
import { fetchWallet, getWalletState, refreshWallet, subscribeWallet } from './wallet.query'
import type { WalletHistoryFilter, WalletHistoryGroup, WalletHistoryItem, WalletHistoryProps } from './WalletHistory'
import type { WalletTransactionDetailData, WalletTransactionDetailProps } from './WalletTransactionDetail'
import type {
  WalletLimitSummary,
  WalletOverviewData,
  WalletOverviewState,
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
    (!__DEV__) ||
    (options?.mode !== 'preview' && Boolean(activeOwnerId))

  // Live state hooks (always called to maintain React hook ordering)
  const [walletState, setWalletState] = useState<WalletOverviewState>(() =>
    getWalletState(activeOwnerId)
  )
  const [refreshing, setRefreshing] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<WalletHistoryFilter>('all')

  useEffect(() => {
    if (!isLive || !activeOwnerId) {
      setWalletState({
        status: 'empty',
        data: null,
        errorMessage: '',
        displayRows: [],
      })
      return
    }

    const unsubscribe = subscribeWallet(activeOwnerId, setWalletState)
    void fetchWallet(activeOwnerId).catch(() => {})

    return () => {
      unsubscribe()
    }
  }, [isLive, activeOwnerId])

  const handleRefresh = useCallback(async () => {
    if (!activeOwnerId) return
    setRefreshing(true)
    try {
      await refreshWallet(activeOwnerId)
    } catch {
      // Errors handled via query subscriber
    } finally {
      setRefreshing(false)
    }
  }, [activeOwnerId])

  // --- 1. PREVIEW MODE (When not logged in or in preview catalog) ---
  if (!isLive) {
    const entries = walletFixture.ledger.entries
    const matching = entries.filter((entry) => matchesEntry(entry, query, filter))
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
    const detailStatus = previewModel.status !== 'success' ? previewModel.status : selected ? 'success' : 'empty'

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
        data: detailStatus === 'success' && selected ? toTransactionDetail(selected) : null,
        preview: true,
        onRetry: () => previewModel.setStatus('success'),
      },
      history: {
        groups: status === 'success' ? groupEntries(matching) : [],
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
      status: 'empty',
      data: null,
      preview: false,
      onRetry: handleRefresh,
    },
    history: {
      groups: [],
      status: 'empty',
      query,
      filter,
      pendingAvailable: false,
      preview: false,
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
      onRefresh: handleRefresh,
    },
  }
}

function toTransactionDetail(entry: LedgerEntry): WalletTransactionDetailData {
  const date = entryDate(entry.createdAt)
  const incoming = isIncoming(entry)
  return {
    title: entry.description?.trim() || entry.type,
    amountLabel: `${incoming ? '+' : '−'}${formatVnd(entry.amount)}`,
    flow: incoming ? 'in' : 'out',
    statusLabel: 'Đã ghi sổ',
    statusTone: 'neutral',
    transactionId: entry.id,
    timeLabel: [date.time, date.label].filter(Boolean).join(' · '),
    typeLabel: entry.type === 'P2P' ? 'Chuyển tiền cá nhân' : entry.type,
    counterparty: entry.counterpartMasked ? { label: 'Đối tác', name: entry.counterpartMasked } : undefined,
    balanceAfterLabel: entry.balanceAfter ? formatVnd(entry.balanceAfter) : undefined,
  }
}

function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().trim()
}

function isIncoming(entry: LedgerEntry): boolean {
  return entry.direction === 'IN' || entry.direction === 'CREDIT'
}

function matchesEntry(entry: LedgerEntry, query: string, filter: WalletHistoryFilter): boolean {
  if (filter === 'pending') return false
  if (filter === 'in' && !isIncoming(entry)) return false
  if (filter === 'out' && isIncoming(entry)) return false
  const text = [entry.description, entry.counterpartMasked, entry.id, entry.referenceId, entry.type]
    .filter(Boolean)
    .join(' ')
  return normalizeSearch(text).includes(normalizeSearch(query))
}

function entryDate(createdAt: string): { id: string; label: string; time: string } {
  const local = new Date(new Date(createdAt).getTime() + 7 * 60 * 60 * 1000)
  if (!Number.isFinite(local.getTime())) return { id: 'unknown-date', label: 'Chưa có ngày giao dịch', time: '' }
  const iso = local.toISOString()
  const [year, month, day] = iso.slice(0, 10).split('-')
  return { id: iso.slice(0, 10), label: `${day}/${month}/${year}`, time: iso.slice(11, 16) }
}

function groupEntries(entries: readonly LedgerEntry[]): WalletHistoryGroup[] {
  const groups = new Map<string, WalletHistoryGroup>()
  for (const entry of entries) {
    const date = entryDate(entry.createdAt)
    const incoming = isIncoming(entry)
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
    groups.set(date.id, { id: date.id, title: date.label, items: [...(group?.items ?? []), item] })
  }
  return [...groups.values()]
}
