import axios from 'axios'
import { ApiError, normalizeAxiosError, unwrap, type ApiResponse } from '@finvault/api-client'
import { errorMessage as formatApiError } from '../../lib/errors'
import { formatVnd } from '../../lib/money'
import { parseLedgerPageDto } from './ledger.schema'
import { WalletContractError } from './wallet.schema'
import type { WalletHistoryFilter, WalletHistoryGroup, WalletHistoryItem } from './WalletHistory'
import type { WalletTransactionDetailData } from './WalletTransactionDetail'
import type {
  LedgerDetailViewModel,
  LedgerDirection,
  LedgerEntryDto,
  LedgerFilter,
  LedgerHistoryViewModel,
  LedgerListStatus,
  LedgerPageDto,
} from './types'

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000
export const DEFAULT_LEDGER_LIMIT = 20

/**
 * Formats an ISO UTC timestamp into fixed Vietnam time (+07:00) using UTC getters only,
 * avoiding any reliance on Intl or device timezone.
 */
export function formatVietnamDateParts(createdAtIso: string): {
  dateKey: string
  dateLabel: string
  timeLabel: string
  fullTimeLabel: string
} {
  const utcMs = Date.parse(createdAtIso)
  if (isNaN(utcMs)) {
    throw new WalletContractError(
      'INVALID_CREATED_AT',
      'Thời gian giao dịch không đúng chuẩn ISO.',
      'createdAt'
    )
  }
  const shifted = new Date(utcMs + VIETNAM_OFFSET_MS)
  const pad2 = (val: number): string => String(val).padStart(2, '0')
  const year = String(shifted.getUTCFullYear())
  const month = pad2(shifted.getUTCMonth() + 1)
  const day = pad2(shifted.getUTCDate())
  const hours = pad2(shifted.getUTCHours())
  const minutes = pad2(shifted.getUTCMinutes())
  const dateKey = `${year}-${month}-${day}`
  const dateLabel = `${day}/${month}/${year}`
  const timeLabel = `${hours}:${minutes}`

  return {
    dateKey,
    dateLabel,
    timeLabel,
    fullTimeLabel: `${timeLabel} · ${dateLabel}`,
  }
}

/**
 * Maps backend transferType + direction into clean Vietnamese labels (Contract C02).
 * Unknown enum values map to "Giao dịch khác" without exposing raw codes or crashing.
 */
export function getLedgerTransferTypeLabel(
  transferType: string,
  direction: LedgerDirection
): string {
  switch (transferType) {
    case 'TOPUP':
      return 'Nạp tiền vào ví'
    case 'PAYMENT':
      return 'Thanh toán'
    case 'REFUND':
      return 'Hoàn tiền'
    case 'ADJUSTMENT':
      return 'Điều chỉnh số dư'
    case 'P2P_TRANSFER':
      return direction === 'CREDIT' ? 'Nhận tiền' : 'Chuyển tiền'
    default:
      return 'Giao dịch khác'
  }
}

/**
 * Normalizes ledger/network errors into safe Vietnamese messages without leaking raw English server strings.
 */
export function describeLedgerError(error: unknown): string {
  if (error instanceof WalletContractError) {
    return 'Dữ liệu lịch sử giao dịch không hợp lệ. Vui lòng thử lại.'
  }
  if (error instanceof ApiError) {
    if (error.code === 'WALLET_NOT_FOUND' || error.status === 404) {
      return 'Tài khoản chưa có ví hoạt động.'
    }
    if (error.code === 'WALLET_LOCKED') {
      return 'Ví của bạn đang bị khóa. Vui lòng liên hệ hỗ trợ.'
    }
    if (error.code === 'SESSION_CHANGED') {
      return 'Phiên đăng nhập đã thay đổi. Vui lòng tải lại.'
    }
    if (error.isTimeout || error.code === 'TIMEOUT') {
      return 'Máy chủ phản hồi quá lâu. Vui lòng thử lại.'
    }
    if (error.isNetwork || error.code === 'NETWORK_ERROR') {
      return 'Không thể kết nối máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.'
    }
    return formatApiError(error)
  }
  return formatApiError(error)
}

/**
 * Merges incoming page items after existing items, strictly deduplicating by item.id
 * while preserving exact server order without re-sorting.
 */
export function mergeLedgerItems(
  existing: readonly LedgerEntryDto[],
  incoming: readonly LedgerEntryDto[]
): LedgerEntryDto[] {
  const seen = new Set<string>()
  const merged: LedgerEntryDto[] = []

  for (const item of existing) {
    if (!seen.has(item.id)) {
      seen.add(item.id)
      merged.push(item)
    }
  }

  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id)
      merged.push(item)
    }
  }

  return merged
}

/**
 * Maps a validated LedgerEntryDto into a WalletHistoryItem (Contract C02).
 * Ledger entries are posted journal records, never pending orders.
 */
export function adaptLedgerEntryToHistoryItem(entry: LedgerEntryDto): WalletHistoryItem {
  const incoming = entry.direction === 'CREDIT'
  const date = formatVietnamDateParts(entry.createdAt)
  const title = getLedgerTransferTypeLabel(entry.transferType, entry.direction)

  return {
    id: entry.id,
    title,
    detail: date.fullTimeLabel,
    amountLabel: `${incoming ? '+' : '−'}${formatVnd(entry.amount)}`,
    flow: incoming ? 'in' : 'out',
    statusLabel: 'Đã ghi sổ',
    statusTone: 'neutral',
    note: entry.note ?? undefined,
  }
}

/**
 * Groups ledger entries by Vietnam date (+07:00) preserving appearance order.
 */
export function groupLedgerEntries(entries: readonly LedgerEntryDto[]): WalletHistoryGroup[] {
  const groups = new Map<string, { id: string; title: string; items: WalletHistoryItem[] }>()

  for (const entry of entries) {
    const date = formatVietnamDateParts(entry.createdAt)
    const item = adaptLedgerEntryToHistoryItem(entry)
    const existingGroup = groups.get(date.dateKey)
    if (existingGroup) {
      existingGroup.items.push(item)
    } else {
      groups.set(date.dateKey, {
        id: date.dateKey,
        title: date.dateLabel,
        items: [item],
      })
    }
  }

  return [...groups.values()]
}

/**
 * Maps a validated LedgerEntryDto into WalletTransactionDetailData (Contract C02).
 * Uses ONLY entry.balanceAfter (never current wallet balance) and leaves feeLabel undefined.
 */
export function adaptLedgerEntryToDetail(entry: LedgerEntryDto): WalletTransactionDetailData {
  const incoming = entry.direction === 'CREDIT'
  const date = formatVietnamDateParts(entry.createdAt)
  const typeLabel = getLedgerTransferTypeLabel(entry.transferType, entry.direction)

  return {
    title: typeLabel,
    amountLabel: `${incoming ? '+' : '−'}${formatVnd(entry.amount)}`,
    flow: incoming ? 'in' : 'out',
    statusLabel: 'Đã ghi sổ',
    statusTone: 'neutral',
    transactionId: entry.transactionId || entry.id,
    timeLabel: date.fullTimeLabel,
    typeLabel,
    message: entry.note ?? undefined,
    feeLabel: undefined,
    balanceAfterLabel: formatVnd(entry.balanceAfter),
  }
}

export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .trim()
}

export function sanitizeLedgerFilter(filter?: WalletHistoryFilter): LedgerFilter {
  if (filter === 'in' || filter === 'out') return filter
  return 'all'
}

export function matchesLedgerEntry(
  entry: LedgerEntryDto,
  query: string,
  filter: WalletHistoryFilter
): boolean {
  const effectiveFilter = sanitizeLedgerFilter(filter)
  if (effectiveFilter === 'in' && entry.direction !== 'CREDIT') return false
  if (effectiveFilter === 'out' && entry.direction !== 'DEBIT') return false

  const normalizedQuery = normalizeSearchText(query)
  if (!normalizedQuery) return true

  const label = getLedgerTransferTypeLabel(entry.transferType, entry.direction)
  const haystack = [
    entry.note,
    entry.id,
    entry.transactionId,
    entry.referenceId,
    entry.transferType,
    label,
  ]
    .filter((part): part is string => Boolean(part))
    .join(' ')

  return normalizeSearchText(haystack).includes(normalizedQuery)
}

export interface ComputeLedgerHistoryInput {
  items: readonly LedgerEntryDto[]
  status: LedgerListStatus
  hasMore: boolean
  loadingMore?: boolean
  errorMessage?: string
  loadMoreError?: string
  query?: string
  filter?: WalletHistoryFilter
}

/**
 * Pure view-model builder for WalletHistory.
 */
export function computeLedgerHistoryViewModel(
  input: ComputeLedgerHistoryInput
): LedgerHistoryViewModel {
  const query = input.query ?? ''
  const filter = input.filter ?? 'all'
  const loadingMore = Boolean(input.loadingMore)
  const errorMessage = input.errorMessage ?? ''
  const loadMoreError = input.loadMoreError ?? ''

  if (input.status === 'loading' || input.status === 'idle') {
    return {
      status: 'loading',
      groups: [],
      hasMore: false,
      loadingMore: false,
      errorMessage: '',
      loadMoreError: '',
      searchLimitedToLoaded: false,
      pendingAvailable: false,
    }
  }

  if (input.status === 'error') {
    return {
      status: 'error',
      groups: [],
      hasMore: false,
      loadingMore: false,
      errorMessage: errorMessage || 'Không thể tải lịch sử giao dịch. Vui lòng thử lại.',
      loadMoreError: '',
      searchLimitedToLoaded: false,
      pendingAvailable: false,
    }
  }

  if (input.status === 'empty' || input.items.length === 0) {
    return {
      status: 'empty',
      groups: [],
      hasMore: false,
      loadingMore: false,
      errorMessage: '',
      loadMoreError: '',
      searchLimitedToLoaded: false,
      pendingAvailable: false,
    }
  }

  const hasNormalizedQuery = normalizeSearchText(query).length > 0
  const matching = input.items.filter((entry) => matchesLedgerEntry(entry, query, filter))
  const searchLimitedToLoaded = hasNormalizedQuery && Boolean(input.hasMore)

  if (matching.length === 0) {
    return {
      status: 'no-results',
      groups: [],
      hasMore: Boolean(input.hasMore),
      loadingMore,
      errorMessage: '',
      loadMoreError,
      searchLimitedToLoaded,
      pendingAvailable: false,
    }
  }

  return {
    status: 'success',
    groups: groupLedgerEntries(matching),
    hasMore: Boolean(input.hasMore),
    loadingMore,
    errorMessage: '',
    loadMoreError,
    searchLimitedToLoaded,
    pendingAvailable: false,
  }
}

export interface ComputeLedgerDetailInput {
  recordId?: string | null
  items: readonly LedgerEntryDto[]
  status: LedgerListStatus
  error?: unknown
  errorMessage?: string
}

/**
 * Pure view-model builder for WalletTransactionDetail.
 */
export function computeLedgerDetailViewModel(
  input: ComputeLedgerDetailInput
): LedgerDetailViewModel {
  const targetId = typeof input.recordId === 'string' ? input.recordId.trim() : ''
  if (!targetId) {
    return {
      status: 'empty',
      data: null,
      errorMessage: '',
    }
  }

  const found = input.items.find((entry) => entry.id === targetId)
  if (found) {
    return {
      status: 'success',
      data: adaptLedgerEntryToDetail(found),
      errorMessage: '',
    }
  }

  if (input.status === 'loading' || input.status === 'idle') {
    return {
      status: 'loading',
      data: null,
      errorMessage: '',
    }
  }

  if (input.error) {
    if (
      input.error instanceof ApiError &&
      (input.error.code === 'WALLET_NOT_FOUND' || input.error.status === 404)
    ) {
      return {
        status: 'empty',
        data: null,
        errorMessage: '',
      }
    }
    return {
      status: 'error',
      data: null,
      errorMessage: input.errorMessage || describeLedgerError(input.error),
    }
  }

  if (input.status === 'error') {
    return {
      status: 'error',
      data: null,
      errorMessage: input.errorMessage || 'Không thể tải chi tiết giao dịch. Vui lòng thử lại.',
    }
  }

  return {
    status: 'empty',
    data: null,
    errorMessage: '',
  }
}

export interface LedgerTransportRequest {
  cursor?: string
  limit: number
  direction?: LedgerDirection
  signal?: AbortSignal
}

export interface FetchLedgerDeps {
  getOwnerId?: () => string | null | undefined
  fetchPage?: (request: LedgerTransportRequest) => Promise<unknown>
}

export interface FetchMyLedgerPageParams {
  expectedOwnerId: string
  cursor?: string | null
  limit?: number
  filter?: LedgerFilter
  signal?: AbortSignal
}

export function filterToDirection(filter?: LedgerFilter): LedgerDirection | undefined {
  if (filter === 'in') return 'CREDIT'
  if (filter === 'out') return 'DEBIT'
  return undefined
}

/**
 * Calls GET /api/wallets/me/ledger with optional cursor/limit/direction and Contract C06 session verification.
 * Uses dynamic import of ../../lib/api when running in app runtime so Node tests remain free of native modules.
 */
export async function fetchMyLedgerPage(
  params: FetchMyLedgerPageParams,
  deps?: FetchLedgerDeps
): Promise<LedgerPageDto> {
  const { expectedOwnerId, signal } = params
  if (!expectedOwnerId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng tải lại.')
  }

  const limit = params.limit ?? DEFAULT_LEDGER_LIMIT
  const cursor =
    typeof params.cursor === 'string' && params.cursor.trim().length > 0
      ? params.cursor.trim()
      : undefined
  const direction = filterToDirection(params.filter)

  let resolveOwnerId: () => string | null | undefined
  let transport: (request: LedgerTransportRequest) => Promise<unknown>

  if (deps?.fetchPage) {
    resolveOwnerId = deps.getOwnerId ?? (() => expectedOwnerId)
    transport = deps.fetchPage
  } else {
    const runtimeApi = await import('../../lib/api')
    resolveOwnerId = deps?.getOwnerId ?? (() => runtimeApi.mobileSessionStore.getUserId())
    transport = async (req: LedgerTransportRequest): Promise<unknown> => {
      if (req.direction === undefined) {
        return runtimeApi.api.wallet.getLedger(
          { cursor: req.cursor, limit: req.limit },
          req.signal
        )
      }
      try {
        const res = await runtimeApi.api.http.get<ApiResponse<unknown>>('/wallets/me/ledger', {
          params: {
            cursor: req.cursor,
            limit: req.limit,
            direction: req.direction,
          },
          signal: req.signal,
        })
        return unwrap(res.data)
      } catch (err: unknown) {
        if (axios.isAxiosError(err)) {
          throw normalizeAxiosError(err)
        }
        throw err
      }
    }
  }

  const ownerBefore = resolveOwnerId() || null
  if (ownerBefore !== expectedOwnerId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng tải lại.')
  }

  const raw = await transport({
    cursor,
    limit,
    direction,
    signal,
  })

  const ownerAfter = resolveOwnerId() || null
  if (ownerAfter !== expectedOwnerId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng tải lại.')
  }

  return parseLedgerPageDto(raw)
}
