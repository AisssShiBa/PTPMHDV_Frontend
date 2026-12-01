import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ApiError } from '@finvault/api-client'
import { WalletContractError } from '../apps/mobile/src/features/wallet/wallet.schema'
import {
  parseLedgerEntryDto,
  parseLedgerPageDto,
} from '../apps/mobile/src/features/wallet/ledger.schema'
import {
  adaptLedgerEntryToDetail,
  adaptLedgerEntryToHistoryItem,
  computeLedgerDetailViewModel,
  computeLedgerHistoryViewModel,
  describeLedgerError,
  fetchMyLedgerPage,
  formatVietnamDateParts,
  getLedgerTransferTypeLabel,
  mergeLedgerItems,
  type LedgerTransportRequest,
} from '../apps/mobile/src/features/wallet/ledger.adapter'
import {
  clearLedgerCache,
  DETAIL_LOOKUP_MAX_PAGES,
  fetchLedgerInitial,
  fetchLedgerMore,
  findLedgerEntryById,
  getLedgerBucketState,
  lookupLedgerEntry,
  refreshLedger,
  switchLedgerFilter,
} from '../apps/mobile/src/features/wallet/ledger.query'
import {
  clearWalletCache,
  fetchWallet,
  getWalletState,
} from '../apps/mobile/src/features/wallet/wallet.query'
import type { LedgerEntryDto } from '../apps/mobile/src/features/wallet/types'

function makeEntry(overrides: Partial<LedgerEntryDto> & { id: string }): LedgerEntryDto {
  return {
    id: overrides.id,
    transactionId: overrides.transactionId ?? `txn_${overrides.id}`,
    transferType: overrides.transferType ?? 'P2P_TRANSFER',
    direction: overrides.direction ?? 'DEBIT',
    amount: overrides.amount ?? '50000.00',
    balanceAfter: overrides.balanceAfter ?? '450000.00',
    referenceId: overrides.referenceId ?? `ref_${overrides.id}`,
    note: overrides.note !== undefined ? overrides.note : 'Chuyển khoản ăn trưa',
    createdAt: overrides.createdAt ?? '2026-11-30T05:30:00.000Z',
  }
}

function createDeferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

// ============================================================================
// 1. Contract C02 — Parse, String IDs, Transfer Types & BigInt Money Precision
// ============================================================================

test('C02: parseLedgerPageDto accepts non-UUID string IDs, null note, zero balanceAfter, and all 5 transferTypes', () => {
  const rawPage = {
    items: [
      {
        id: '1042',
        transactionId: 'tx_topup_01',
        transferType: 'TOPUP',
        direction: 'CREDIT',
        amount: '200000.00',
        balanceAfter: '200000.00',
        referenceId: 'ref_01',
        note: null,
        createdAt: '2026-11-30T18:30:00.000Z',
      },
      {
        id: '999999999999',
        transactionId: 'tx_pay_02',
        transferType: 'PAYMENT',
        direction: 'DEBIT',
        amount: '50000',
        balanceAfter: '0.00',
        referenceId: 'ref_02',
        note: '   ',
        createdAt: '2026-11-30T10:15:00.000Z',
      },
      {
        id: '1040',
        transactionId: 'tx_ref_03',
        transferType: 'REFUND',
        direction: 'CREDIT',
        amount: '15000.00',
        balanceAfter: '15000',
        referenceId: 'ref_03',
        note: 'Hoàn tiền đơn hàng',
        createdAt: '2026-11-29T08:00:00.000Z',
      },
      {
        id: '1039',
        transactionId: 'tx_p2p_04',
        transferType: 'P2P_TRANSFER',
        direction: 'DEBIT',
        amount: '90071992547409999.00',
        balanceAfter: '90071992547419999.00',
        referenceId: 'ref_04',
        note: 'Khoản lớn vượt MAX_SAFE_INTEGER',
        createdAt: '2026-11-28T08:00:00.000Z',
      },
      {
        id: '1038',
        transactionId: 'tx_adj_05',
        transferType: 'ADJUSTMENT',
        direction: 'CREDIT',
        amount: '1000',
        balanceAfter: '0',
        referenceId: 'ref_05',
        note: undefined,
        createdAt: '2026-11-27T08:00:00.000Z',
      },
    ],
    nextCursor: 'cur_next_page',
  }

  const parsed = parseLedgerPageDto(rawPage)
  assert.equal(parsed.items.length, 5)
  assert.equal(parsed.nextCursor, 'cur_next_page')
  assert.equal(parsed.items[0].id, '1042')
  assert.equal(parsed.items[0].note, null)
  assert.equal(parsed.items[1].id, '999999999999')
  assert.equal(parsed.items[1].note, null, 'whitespace-only note normalizes to null')
  assert.equal(parsed.items[3].amount, '90071992547409999.00', 'preserves string exceeding MAX_SAFE_INTEGER')

  // Verify Vietnam (+07:00) date math across UTC midnight (18:30Z -> 01:30 next day)
  const vnDate = formatVietnamDateParts(parsed.items[0].createdAt)
  assert.equal(vnDate.dateKey, '2026-12-01')
  assert.equal(vnDate.fullTimeLabel, '01:30 · 01/12/2026')

  // Verify giant BigInt formatting in history item
  const giantItem = adaptLedgerEntryToHistoryItem(parsed.items[3])
  assert.equal(giantItem.amountLabel, '−90.071.992.547.409.999 ₫')
})

test('C02: rejects { entries }, numeric/negative/fractional money, and invalid ISO createdAt; maps unknown transferType safely', () => {
  // Legacy { entries } shape must be rejected
  assert.throws(
    () => parseLedgerPageDto({ entries: [], nextCursor: null }),
    (err: unknown) => err instanceof WalletContractError && err.field === 'items'
  )

  // Numeric amount rejected
  assert.throws(
    () =>
      parseLedgerEntryDto({
        ...makeEntry({ id: '1' }),
        amount: 50000,
      }),
    (err: unknown) => err instanceof WalletContractError && err.field === 'amount'
  )

  // Negative or non-zero cents rejected
  assert.throws(
    () => parseLedgerEntryDto(makeEntry({ id: '2', amount: '-1000' })),
    WalletContractError
  )
  assert.throws(
    () => parseLedgerEntryDto(makeEntry({ id: '3', balanceAfter: '1250.55' })),
    WalletContractError
  )

  // Invalid ISO createdAt rejected
  assert.throws(
    () => parseLedgerEntryDto(makeEntry({ id: '4', createdAt: '30/11/2026 10:00' })),
    (err: unknown) => err instanceof WalletContractError && err.field === 'createdAt'
  )

  // Unknown transferType maps to safe Vietnamese fallback without raw code
  assert.equal(getLedgerTransferTypeLabel('INTERNAL_SWEEP_V2', 'CREDIT'), 'Giao dịch khác')
  assert.equal(getLedgerTransferTypeLabel('P2P_TRANSFER', 'CREDIT'), 'Nhận tiền')
  assert.equal(getLedgerTransferTypeLabel('P2P_TRANSFER', 'DEBIT'), 'Chuyển tiền')
  assert.equal(getLedgerTransferTypeLabel('TOPUP', 'CREDIT'), 'Nạp tiền vào ví')
  assert.equal(getLedgerTransferTypeLabel('PAYMENT', 'DEBIT'), 'Thanh toán')
  assert.equal(getLedgerTransferTypeLabel('REFUND', 'CREDIT'), 'Hoàn tiền')
  assert.equal(getLedgerTransferTypeLabel('ADJUSTMENT', 'DEBIT'), 'Điều chỉnh số dư')
})

// ============================================================================
// 2. Cursor Pagination, Deduplication, Loop Guard & Retry on loadMore Error
// ============================================================================

test('Pagination: deduplicates overlapping IDs across pages, preserves server order, and stops on null or repeated cursor', async () => {
  clearLedgerCache()
  const ownerId = 'usr_pag_01'
  let callCount = 0

  const deps = {
    getOwnerId: () => ownerId,
    fetchPage: async (req: LedgerTransportRequest) => {
      callCount += 1
      if (!req.cursor) {
        return {
          items: [makeEntry({ id: '300' }), makeEntry({ id: '299' })],
          nextCursor: 'cur_p1',
        }
      }
      if (req.cursor === 'cur_p1') {
        // Contains overlapping id '299' + new items '298', '297', and returns repeated cursor 'cur_p1'
        return {
          items: [makeEntry({ id: '299' }), makeEntry({ id: '298' }), makeEntry({ id: '297' })],
          nextCursor: 'cur_p1',
        }
      }
      return { items: [], nextCursor: null }
    },
  }

  await fetchLedgerInitial(ownerId, { deps })
  let state = getLedgerBucketState(ownerId, 'all')
  assert.deepEqual(
    state.items.map((i) => i.id),
    ['300', '299']
  )
  assert.equal(state.nextCursor, 'cur_p1')

  // Trigger concurrent duplicate loadMore -> second call must be ignored
  const [res1, res2] = await Promise.all([
    fetchLedgerMore(ownerId, { deps }),
    fetchLedgerMore(ownerId, { deps }),
  ])
  assert.ok(res1 !== null)
  assert.equal(res2, null, 'duplicate in-flight fetchLedgerMore must be ignored')
  assert.equal(callCount, 2)

  state = getLedgerBucketState(ownerId, 'all')
  assert.deepEqual(
    state.items.map((i) => i.id),
    ['300', '299', '298', '297'],
    'overlapping id 299 deduplicated while preserving exact server order'
  )
  assert.equal(
    state.nextCursor,
    null,
    'repeated cursor from server must terminate pagination to prevent infinite loop'
  )

  // Calling fetchLedgerMore when nextCursor is null does nothing
  const resAfterEnd = await fetchLedgerMore(ownerId, { deps })
  assert.equal(resAfterEnd, null)
  assert.equal(callCount, 2)
})

test('Pagination: loadMore failure preserves loaded items, sets loadMoreError, and allows retry', async () => {
  clearLedgerCache()
  const ownerId = 'usr_pag_retry'
  let shouldFailMore = true

  const deps = {
    getOwnerId: () => ownerId,
    fetchPage: async (req: LedgerTransportRequest) => {
      if (!req.cursor) {
        return {
          items: [makeEntry({ id: '501' }), makeEntry({ id: '500' })],
          nextCursor: 'cur_500',
        }
      }
      if (shouldFailMore) {
        throw new ApiError(0, 'NETWORK_ERROR', 'Network down', undefined, undefined, false, true)
      }
      return {
        items: [makeEntry({ id: '499' })],
        nextCursor: null,
      }
    },
  }

  await fetchLedgerInitial(ownerId, { deps })

  await assert.rejects(() => fetchLedgerMore(ownerId, { deps }))
  const failedState = getLedgerBucketState(ownerId, 'all')
  assert.equal(failedState.status, 'success', 'page 1 remains visible on loadMore failure')
  assert.deepEqual(
    failedState.items.map((i) => i.id),
    ['501', '500']
  )
  assert.equal(failedState.nextCursor, 'cur_500', 'cursor retained for retry')
  assert.ok(failedState.loadMoreError.length > 0, 'loadMoreError populated in Vietnamese')

  // Retry succeeds
  shouldFailMore = false
  await fetchLedgerMore(ownerId, { deps })
  const recoveredState = getLedgerBucketState(ownerId, 'all')
  assert.deepEqual(
    recoveredState.items.map((i) => i.id),
    ['501', '500', '499']
  )
  assert.equal(recoveredState.loadMoreError, '')
  assert.equal(recoveredState.nextCursor, null)
})

// ============================================================================
// 3. Epoch & AbortController Race Protection
// ============================================================================

test('Race: refresh during in-flight loadMore discards stale loadMore response; switching filter mid-flight discards old filter response', async () => {
  clearLedgerCache()
  const ownerId = 'usr_race_01'
  const staleMoreDeferred = createDeferred<unknown>()
  let initialCounter = 0

  const deps = {
    getOwnerId: () => ownerId,
    fetchPage: async (req: LedgerTransportRequest) => {
      if (req.cursor === 'cur_old') {
        return staleMoreDeferred.promise
      }
      initialCounter += 1
      if (initialCounter === 1) {
        return {
          items: [makeEntry({ id: 'old_1' })],
          nextCursor: 'cur_old',
        }
      }
      return {
        items: [makeEntry({ id: 'fresh_2' }), makeEntry({ id: 'fresh_1' })],
        nextCursor: null,
      }
    },
  }

  await fetchLedgerInitial(ownerId, { deps })
  const loadMorePromise = fetchLedgerMore(ownerId, { deps })

  // Trigger refresh while loadMore is still in flight
  const refreshPromise = refreshLedger(ownerId, { deps })
  await refreshPromise

  // Resolve stale loadMore AFTER refresh completed
  staleMoreDeferred.resolve({
    items: [makeEntry({ id: 'stale_0' })],
    nextCursor: 'cur_stale',
  })
  await loadMorePromise

  const state = getLedgerBucketState(ownerId, 'all')
  assert.deepEqual(
    state.items.map((i) => i.id),
    ['fresh_2', 'fresh_1'],
    'stale loadMore response must be completely discarded'
  )
  assert.equal(state.nextCursor, null)

  // Filter switch mid-flight: 'in' started, then switched to 'out' before 'in' finishes
  const slowInDeferred = createDeferred<unknown>()
  const filterDeps = {
    getOwnerId: () => ownerId,
    fetchPage: async (req: LedgerTransportRequest) => {
      if (req.direction === 'CREDIT') {
        return slowInDeferred.promise
      }
      return {
        items: [makeEntry({ id: 'out_only_1', direction: 'DEBIT' })],
        nextCursor: null,
      }
    },
  }

  const inPromise = fetchLedgerInitial(ownerId, { filter: 'in', deps: filterDeps })
  await switchLedgerFilter(ownerId, 'in', 'out', { deps: filterDeps })

  slowInDeferred.resolve({
    items: [makeEntry({ id: 'late_in_1', direction: 'CREDIT' })],
    nextCursor: null,
  })
  await inPromise

  const inState = getLedgerBucketState(ownerId, 'in')
  const outState = getLedgerBucketState(ownerId, 'out')
  assert.equal(inState.items.length, 0, 'aborted in-filter response must not populate cache')
  assert.deepEqual(
    outState.items.map((i) => i.id),
    ['out_only_1']
  )
})

// ============================================================================
// 4. Filters, Direction Query Param, Search & Never Pending
// ============================================================================

test('Filters & ViewModel: maps direction params, blocks pending, searches with/without diacritics, and flags searchLimitedToLoaded', async () => {
  const capturedRequests: LedgerTransportRequest[] = []
  const ownerId = 'usr_filter_01'
  const deps = {
    getOwnerId: () => ownerId,
    fetchPage: async (req: LedgerTransportRequest) => {
      capturedRequests.push(req)
      return { items: [], nextCursor: null }
    },
  }

  await fetchMyLedgerPage({ expectedOwnerId: ownerId, filter: 'all' }, deps)
  await fetchMyLedgerPage({ expectedOwnerId: ownerId, filter: 'in' }, deps)
  await fetchMyLedgerPage({ expectedOwnerId: ownerId, filter: 'out' }, deps)

  assert.equal(capturedRequests[0].direction, undefined, 'all filter must not send direction')
  assert.equal(capturedRequests[1].direction, 'CREDIT', 'in filter sends CREDIT')
  assert.equal(capturedRequests[2].direction, 'DEBIT', 'out filter sends DEBIT')

  const entries: LedgerEntryDto[] = [
    makeEntry({
      id: '901',
      direction: 'CREDIT',
      transferType: 'TOPUP',
      amount: '150000.00',
      note: 'Nạp tiền học phí tháng 12',
    }),
    makeEntry({
      id: '902',
      direction: 'DEBIT',
      transferType: 'ADJUSTMENT',
      amount: '25000',
      note: 'Điều chỉnh đối soát',
    }),
  ]

  const allVm = computeLedgerHistoryViewModel({
    items: entries,
    status: 'success',
    hasMore: true,
    query: '',
    filter: 'pending', // 'pending' is blocked and treated safely
  })
  assert.equal(allVm.pendingAvailable, false)
  assert.equal(allVm.searchLimitedToLoaded, false)
  const renderedItems = allVm.groups.flatMap((g) => g.items)
  assert.equal(renderedItems.length, 2)
  assert.equal(renderedItems[0].amountLabel, '+150.000 ₫')
  assert.equal(renderedItems[0].flow, 'in')
  assert.equal(renderedItems[1].amountLabel, '−25.000 ₫')
  assert.equal(renderedItems[1].flow, 'out')
  for (const item of renderedItems) {
    assert.equal(item.statusLabel, 'Đã ghi sổ')
    assert.equal(item.statusTone, 'neutral')
  }

  // Diacritic-insensitive search + searchLimitedToLoaded when hasMore is true
  const searchHitVm = computeLedgerHistoryViewModel({
    items: entries,
    status: 'success',
    hasMore: true,
    query: 'dieu chinh doi soat',
    filter: 'all',
  })
  assert.equal(searchHitVm.status, 'success')
  assert.equal(searchHitVm.searchLimitedToLoaded, true)
  assert.equal(searchHitVm.groups.flatMap((g) => g.items).length, 1)

  // Non-matching query yields 'no-results' (distinct from 'empty')
  const noResultsVm = computeLedgerHistoryViewModel({
    items: entries,
    status: 'success',
    hasMore: false,
    query: 'khong ton tai xyz',
    filter: 'all',
  })
  assert.equal(noResultsVm.status, 'no-results')
  assert.equal(noResultsVm.searchLimitedToLoaded, false)

  const emptyVm = computeLedgerHistoryViewModel({
    items: [],
    status: 'empty',
    hasMore: false,
    query: '',
    filter: 'all',
  })
  assert.equal(emptyVm.status, 'empty')
})

// ============================================================================
// 5. Transaction Detail Lookup & Bounded Multi-page Resolution
// ============================================================================

test('Detail: resolves exact numeric recordId, uses historical balanceAfter, auto-fetches up to DETAIL_LOOKUP_MAX_PAGES, and checks sibling filter caches', async () => {
  clearLedgerCache()
  const ownerId = 'usr_detail_01'

  const sample = makeEntry({
    id: '778899',
    transactionId: 'txn_real_778899',
    direction: 'DEBIT',
    transferType: 'PAYMENT',
    amount: '120000.00',
    balanceAfter: '380000.00',
    note: 'Thanh toán điện lực',
  })

  // Pure detail view-model states
  const detailData = adaptLedgerEntryToDetail(sample)
  assert.equal(detailData.balanceAfterLabel, '380.000 ₫')
  assert.equal(detailData.feeLabel, undefined)
  assert.equal(detailData.transactionId, 'txn_real_778899')

  assert.deepEqual(
    computeLedgerDetailViewModel({ recordId: '', items: [sample], status: 'success' }),
    { status: 'empty', data: null, errorMessage: '' }
  )
  assert.deepEqual(
    computeLedgerDetailViewModel({ recordId: 'missing', items: [sample], status: 'success' }),
    { status: 'empty', data: null, errorMessage: '' }
  )
  assert.equal(
    computeLedgerDetailViewModel({ recordId: '778899', items: [], status: 'loading' }).data,
    null
  )
  assert.equal(
    computeLedgerDetailViewModel({
      recordId: '778899',
      items: [],
      status: 'error',
      error: new ApiError(500, 'INTERNAL_ERROR', 'Raw English Boom'),
    }).data,
    null
  )

  // Auto-pagination finds item on page 3 (within DETAIL_LOOKUP_MAX_PAGES = 5)
  let pageCalls = 0
  const multiPageDeps = {
    getOwnerId: () => ownerId,
    fetchPage: async (req: LedgerTransportRequest) => {
      pageCalls += 1
      if (!req.cursor) {
        return { items: [makeEntry({ id: 'p1_item' })], nextCursor: 'c1' }
      }
      if (req.cursor === 'c1') {
        return { items: [makeEntry({ id: 'p2_item' })], nextCursor: 'c2' }
      }
      if (req.cursor === 'c2') {
        return { items: [sample], nextCursor: 'c3' }
      }
      return { items: [makeEntry({ id: `p${pageCalls}_item` })], nextCursor: `c${pageCalls}` }
    },
  }

  const foundOnPage3 = await lookupLedgerEntry(ownerId, '778899', { deps: multiPageDeps })
  assert.equal(foundOnPage3.status, 'success')
  assert.equal(foundOnPage3.data?.balanceAfterLabel, '380.000 ₫')
  assert.equal(pageCalls, 3)

  // Exceeding DETAIL_LOOKUP_MAX_PAGES stops at 5 pages and returns empty (data = null)
  clearLedgerCache()
  let boundedCalls = 0
  const endlessDeps = {
    getOwnerId: () => ownerId,
    fetchPage: async () => {
      boundedCalls += 1
      return {
        items: [makeEntry({ id: `item_${boundedCalls}` })],
        nextCursor: `cursor_${boundedCalls}`,
      }
    },
  }

  const beyondMax = await lookupLedgerEntry(ownerId, 'item_99', { deps: endlessDeps })
  assert.equal(beyondMax.status, 'empty')
  assert.equal(beyondMax.data, null)
  assert.equal(boundedCalls, DETAIL_LOOKUP_MAX_PAGES)

  // Finds entry already cached in 'in' bucket without triggering 'all' network requests
  clearLedgerCache()
  let allNetworkCalls = 0
  await fetchLedgerInitial(ownerId, {
    filter: 'in',
    deps: {
      getOwnerId: () => ownerId,
      fetchPage: async () => ({
        items: [makeEntry({ id: 'in_cached_42', direction: 'CREDIT' })],
        nextCursor: null,
      }),
    },
  })

  const foundInSiblingBucket = await lookupLedgerEntry(ownerId, 'in_cached_42', {
    deps: {
      getOwnerId: () => ownerId,
      fetchPage: async () => {
        allNetworkCalls += 1
        return { items: [], nextCursor: null }
      },
    },
  })
  assert.equal(foundInSiblingBucket.status, 'success')
  assert.equal(allNetworkCalls, 0, 'found directly in cached sibling filter bucket')
})

// ============================================================================
// 6. Backend Error Normalization & 400 Invalid Cursor Single Reload
// ============================================================================

test('Backend errors: 404 WALLET_NOT_FOUND -> empty; 400 INVALID_CURSOR -> reloads from page 1 once; 401/5xx/timeout -> safe Vietnamese error', async () => {
  clearLedgerCache()
  const ownerNoWallet = 'usr_no_wallet'

  await fetchLedgerInitial(ownerNoWallet, {
    deps: {
      getOwnerId: () => ownerNoWallet,
      fetchPage: async () => {
        throw new ApiError(404, 'WALLET_NOT_FOUND', 'Wallet was not found')
      },
    },
  })
  const emptyState = getLedgerBucketState(ownerNoWallet, 'all')
  assert.equal(emptyState.status, 'empty')
  assert.equal(emptyState.items.length, 0)

  // 400 INVALID_CURSOR on loadMore clears cursor and reloads page 1 exactly once
  const ownerBadCursor = 'usr_bad_cursor'
  const cursorHistory: Array<string | undefined> = []
  const badCursorDeps = {
    getOwnerId: () => ownerBadCursor,
    fetchPage: async (req: LedgerTransportRequest) => {
      cursorHistory.push(req.cursor)
      if (req.cursor === 'expired_cursor') {
        throw new ApiError(400, 'INVALID_CURSOR', 'Invalid cursor token')
      }
      if (cursorHistory.length === 1) {
        return { items: [makeEntry({ id: 'old_page_1' })], nextCursor: 'expired_cursor' }
      }
      return { items: [makeEntry({ id: 'reloaded_page_1' })], nextCursor: null }
    },
  }

  await fetchLedgerInitial(ownerBadCursor, { deps: badCursorDeps })
  await fetchLedgerMore(ownerBadCursor, { deps: badCursorDeps })

  assert.deepEqual(cursorHistory, [undefined, 'expired_cursor', undefined])
  const reloadedState = getLedgerBucketState(ownerBadCursor, 'all')
  assert.equal(reloadedState.status, 'success')
  assert.deepEqual(
    reloadedState.items.map((i) => i.id),
    ['reloaded_page_1']
  )
  assert.equal(reloadedState.nextCursor, null)

  // 401 / 500 / Timeout errors never leak raw English message
  const msg500 = describeLedgerError(
    new ApiError(500, 'INTERNAL_SERVER_ERROR', 'SELECT * FROM ledger_entries failed')
  )
  const msg401 = describeLedgerError(new ApiError(401, 'SESSION_EXPIRED', 'jwt expired'))
  const msgTimeout = describeLedgerError(
    new ApiError(0, 'TIMEOUT', 'timeout of 10000ms exceeded', undefined, undefined, true, false)
  )
  assert.ok(!msg500.includes('SELECT'), 'raw SQL/English message must never leak')
  assert.ok(!msg401.includes('jwt expired'), 'raw jwt message must never leak')
  assert.equal(msgTimeout, 'Máy chủ phản hồi quá lâu. Vui lòng thử lại.')
})

// ============================================================================
// 7. Contract C06 — Session Isolation, Mid-flight Switch & Cache Purge
// ============================================================================

test('C06: isolates userA vs userB caches, aborts/discards on session switch, and clearWalletCache purges both wallet and ledger', async () => {
  clearWalletCache()
  let activeSessionUser: string | null = 'user_A'

  await fetchLedgerInitial('user_A', {
    deps: {
      getOwnerId: () => activeSessionUser,
      fetchPage: async () => ({
        items: [makeEntry({ id: 'secret_A_1', note: 'Riêng của A' })],
        nextCursor: null,
      }),
    },
  })

  // user_B cannot see user_A's list or detail
  assert.equal(getLedgerBucketState('user_B', 'all').items.length, 0)
  assert.equal(findLedgerEntryById('user_B', 'secret_A_1'), null)
  activeSessionUser = 'user_B'
  const userBLookup = await lookupLedgerEntry('user_B', 'secret_A_1', {
    deps: {
      getOwnerId: () => activeSessionUser,
      fetchPage: async () => ({ items: [], nextCursor: null }),
    },
  })
  assert.equal(userBLookup.status, 'empty')
  assert.equal(userBLookup.data, null)

  // Session switches mid-fetch -> throws SESSION_CHANGED and does not write cache
  activeSessionUser = 'user_A'
  await assert.rejects(
    () =>
      fetchLedgerInitial('user_A', {
        force: true,
        deps: {
          getOwnerId: () => activeSessionUser,
          fetchPage: async () => {
            activeSessionUser = 'user_B'
            return { items: [makeEntry({ id: 'leaked_item' })], nextCursor: null }
          },
        },
      }),
    (err: unknown) => err instanceof ApiError && err.code === 'SESSION_CHANGED'
  )
  assert.equal(findLedgerEntryById('user_B', 'leaked_item'), null)

  // Slow response from user_A arriving after clearWalletCache() + switch to user_B does not overwrite
  clearWalletCache()
  activeSessionUser = 'user_A'
  const slowUserADeferred = createDeferred<unknown>()
  const slowUserAPromise = fetchLedgerInitial('user_A', {
    deps: {
      getOwnerId: () => activeSessionUser,
      fetchPage: () => slowUserADeferred.promise,
    },
  })

  // Populate wallet cache too so we verify clearWalletCache clears both K02 + K03
  await fetchWallet('user_B', { force: false }).catch(() => {})
  clearWalletCache()
  activeSessionUser = 'user_B'

  slowUserADeferred.resolve({
    items: [makeEntry({ id: 'late_A_after_logout' })],
    nextCursor: null,
  })
  await slowUserAPromise.catch(() => {})

  assert.equal(getWalletState('user_A').data, null)
  assert.equal(getLedgerBucketState('user_A', 'all').items.length, 0)
  assert.equal(findLedgerEntryById('user_A', 'late_A_after_logout'), null)
})

// ============================================================================
// 8. Static Code Audit on ledger.*.ts
// ============================================================================

test('Static audit: ledger.*.ts contains no float/Number money coercions, no static lib/api or sessionStore imports, and no circular wallet.query import', () => {
  const currentDir = path.dirname(fileURLToPath(import.meta.url))
  const walletFeatureDir = path.resolve(currentDir, '../apps/mobile/src/features/wallet')
  const files = ['ledger.schema.ts', 'ledger.adapter.ts', 'ledger.query.ts']

  for (const filename of files) {
    const content = fs.readFileSync(path.join(walletFeatureDir, filename), 'utf8')

    assert.equal(
      /\b(?:Number|parseFloat|parseInt)\s*\(/.test(content),
      false,
      `${filename} must not use Number(), parseFloat(), or parseInt()`
    )
    assert.equal(
      /\.toFixed\s*\(/.test(content),
      false,
      `${filename} must not use .toFixed()`
    )
    assert.equal(
      /^\s*import\s+.*from\s+['"][^'"]*(?:lib\/api|sessionStore)['"]/m.test(content),
      false,
      `${filename} must not statically import lib/api or sessionStore at top level`
    )
  }

  const ledgerQuerySource = fs.readFileSync(
    path.join(walletFeatureDir, 'ledger.query.ts'),
    'utf8'
  )
  assert.equal(
    /wallet\.query/.test(ledgerQuerySource),
    false,
    'ledger.query.ts must not import wallet.query.ts (strictly one-way dependency)'
  )
})
