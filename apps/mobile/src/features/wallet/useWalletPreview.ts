import { useState } from 'react'
import type { LedgerEntry } from '@finvault/api-client'
import { useFeatureScaffold, type FeatureScaffoldModel } from '../../lib/featureScaffold'
import { formatVnd } from '../../lib/money'
import { walletFixture, walletPages, walletUi } from './fixtures'
import type { WalletHistoryFilter, WalletHistoryGroup, WalletHistoryItem, WalletHistoryProps } from './WalletHistory'
import type { WalletTransactionDetailData, WalletTransactionDetailProps } from './WalletTransactionDetail'
import type { WalletView } from './types'

type WalletPreviewModel = FeatureScaffoldModel & {
  ui: typeof walletUi
  history: WalletHistoryProps
  detail: WalletTransactionDetailProps
}

// TODO(api): replace the fixture source in this hook, preserving its public model.
// Preview callbacks below only change local UI state; they never fetch or mutate money.
export function useWalletPreview(view: WalletView, recordId?: string): WalletPreviewModel {
  const model = useFeatureScaffold(walletPages, view)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<WalletHistoryFilter>('all')
  const entries = walletFixture.ledger.entries
  const matching = entries.filter((entry) => matchesEntry(entry, query, filter))
  const status = model.status !== 'success' ? model.status
    : entries.length === 0 ? 'empty' : matching.length === 0 ? 'no-results' : 'success'
  const selected = view === 'detail' && recordId ? entries.find((entry) => entry.id === recordId) : undefined
  const detailStatus = model.status !== 'success' ? model.status : selected ? 'success' : 'empty'

  return {
    ...model,
    ui: walletUi,
    detail: {
      status: detailStatus,
      data: detailStatus === 'success' && selected ? toTransactionDetail(selected) : null,
      preview: true,
      onRetry: () => model.setStatus('success'),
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
        // Ledger entries do not supply pending/held orders.
        if (next !== 'pending') setFilter(next)
      },
      onResetFilters: () => { setQuery(''); setFilter('all') },
      onRefresh: () => model.setStatus('success'),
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
    // Use only the historical balance on this entry, never the current wallet balance.
    balanceAfterLabel: entry.balanceAfter ? formatVnd(entry.balanceAfter) : undefined,
    // Ledger does not supply fee, channel or refund details; leave them absent.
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
  const text = [entry.description, entry.counterpartMasked, entry.id, entry.referenceId, entry.type].filter(Boolean).join(' ')
  return normalizeSearch(text).includes(normalizeSearch(query))
}

function entryDate(createdAt: string): { id: string; label: string; time: string } {
  // Display a consistent Vietnam date on devices in other time zones, without Intl.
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
      // A ledger entry proves posting, not the terminal status of a funding order.
      statusLabel: 'Đã ghi sổ',
      statusTone: 'neutral',
    }
    const group = groups.get(date.id)
    groups.set(date.id, { id: date.id, title: date.label, items: [...(group?.items ?? []), item] })
  }
  return [...groups.values()]
}
