import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ApiError } from '@finvault/api-client'
import {
  clearWalletCache,
  fetchWallet,
  getWalletState,
  hasWalletInRam,
  isWalletBalanceInvariantValid,
} from '../apps/mobile/src/features/wallet/wallet.query'
import {
  fetchLedgerInitial,
  getLedgerBucketState,
  subscribeLedgerBucket,
} from '../apps/mobile/src/features/wallet/ledger.query'
import {
  invalidateWalletAndLedger,
  resolveWalletSyncScope,
  subscribeWalletSync,
  syncWalletAfterOrder,
} from '../apps/mobile/src/features/wallet/wallet.sync'
import type {
  LedgerPageDto,
  WalletOverviewData,
  WalletSyncReason,
  WalletSyncResult,
} from '../apps/mobile/src/features/wallet/types'

const USER_A = '11111111-1111-4111-8111-111111111111'
const USER_B = '22222222-2222-4222-8222-222222222222'

function createDeferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function makeWallet(
  userId: string,
  balance: string,
  heldBalance: string,
  availableBalance: string
): WalletOverviewData {
  return {
    walletId: '101',
    userId,
    balance,
    heldBalance,
    availableBalance,
    currency: 'VND',
    status: 'ACTIVE',
    kycTier: 1,
    limits: {
      dailyLimit: '5000000',
      dailyUsed: '0',
      monthlyLimit: '20000000',
      monthlyUsed: '0',
    },
    updatedAt: '2026-12-01T10:00:00.000Z',
  }
}

function makeLedgerPage(id: string, amount: string, balanceAfter: string): LedgerPageDto {
  return {
    items: [
      {
        id,
        transactionId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        direction: 'CREDIT',
        amount,
        balanceAfter,
        referenceId: `ref_${id}`,
        transferType: 'TOPUP',
        note: `Entry ${id}`,
        createdAt: '2026-12-01T10:00:00.000Z',
      },
    ],
    nextCursor: null,
  }
}

// ============================================================================
// 1. T24 — All 6 Order Completion Flows (topup, cashout, p2p, utility, refund, merchant)
// ============================================================================

test('1. T24: syncWalletAfterOrder refreshes wallet & ledger from server for all 6 completion reasons without local arithmetic', async () => {
  clearWalletCache()
  const reasons: WalletSyncReason[] = ['topup', 'cashout', 'p2p', 'utility', 'refund', 'merchant']
  const events: WalletSyncResult[] = []
  const unsub = subscribeWalletSync(USER_A, (ev) => events.push(ev))

  let step = 0
  for (const reason of reasons) {
    step += 1
    let walletCalls = 0
    let ledgerCalls = 0
    const serverBalance = `${step * 100000}`

    assert.equal(resolveWalletSyncScope({ reason }), 'wallet-and-ledger')

    const res = await syncWalletAfterOrder(
      USER_A,
      { reason, referenceId: `ord_${reason}_${step}` },
      {
        now: () => 1700000000000 + step,
        walletDeps: {
          getOwnerId: () => USER_A,
          fetchOverview: async (id) => {
            assert.equal(id, USER_A)
            walletCalls += 1
            return makeWallet(USER_A, serverBalance, '0', serverBalance)
          },
        },
        ledgerDeps: {
          getOwnerId: () => USER_A,
          fetchPage: async () => {
            ledgerCalls += 1
            return makeLedgerPage(`l_${step}`, '100000', serverBalance)
          },
        },
      }
    )

    assert.equal(res.walletSynced, true)
    assert.equal(res.ledgerSynced, true)
    assert.equal(res.stalePreserved, false)
    assert.equal(res.reason, reason)
    assert.equal(res.scope, 'wallet-and-ledger')
    assert.equal(walletCalls, 1)
    assert.equal(ledgerCalls, 1)
    assert.equal(getWalletState(USER_A).data?.balance, serverBalance)
  }

  assert.equal(events.length, 6)
  unsub()
})

// ============================================================================
// 2. T24 — hold / release Default to wallet-only (0 Ledger Calls)
// ============================================================================

test('2. T24: hold and release default to wallet-only, updating heldBalance/availableBalance from server with 0 ledger calls', async () => {
  clearWalletCache()
  let ledgerCalls = 0

  const holdRes = await syncWalletAfterOrder(
    USER_A,
    { reason: 'hold', referenceId: 'hold_01' },
    {
      walletDeps: {
        getOwnerId: () => USER_A,
        fetchOverview: async () => makeWallet(USER_A, '500000', '150000', '350000'),
      },
      ledgerDeps: {
        getOwnerId: () => USER_A,
        fetchLedgerPage: async () => {
          ledgerCalls += 1
          return makeLedgerPage('unexpected', '150000', '350000')
        },
      },
    }
  )

  assert.equal(holdRes.scope, 'wallet-only')
  assert.equal(holdRes.walletSynced, true)
  assert.equal(holdRes.ledgerSynced, true)
  assert.equal(ledgerCalls, 0)
  assert.equal(getWalletState(USER_A).data?.heldBalance, '150000')
  assert.equal(getWalletState(USER_A).data?.availableBalance, '350000')

  const releaseRes = await syncWalletAfterOrder(
    USER_A,
    { reason: 'release', referenceId: 'hold_01' },
    {
      walletDeps: {
        getOwnerId: () => USER_A,
        fetchOverview: async () => makeWallet(USER_A, '500000', '0', '500000'),
      },
      ledgerDeps: {
        getOwnerId: () => USER_A,
        fetchLedgerPage: async () => {
          ledgerCalls += 1
          return makeLedgerPage('unexpected2', '150000', '500000')
        },
      },
    }
  )

  assert.equal(releaseRes.scope, 'wallet-only')
  assert.equal(ledgerCalls, 0)
  assert.equal(getWalletState(USER_A).data?.heldBalance, '0')
  assert.equal(getWalletState(USER_A).data?.availableBalance, '500000')
})

// ============================================================================
// 3. T24 — Stale In-Flight Superseding & pendingResync Coalescing (Scope Upgrade)
// ============================================================================

test('3. T24: force refresh aborts stale in-flight GET and pendingResync runs at most 1 trailing pass upgrading scope', async () => {
  clearWalletCache()

  // 3A. Stale pre-mutation fetchWallet(100k) in-flight -> syncWalletAfterOrder(40k) supersedes it
  const staleDeferred = createDeferred<WalletOverviewData>()
  let staleSignalAborted = false

  const stalePromise = fetchWallet(USER_A, {
    deps: {
      getOwnerId: () => USER_A,
      fetchOverview: async (_id, signal) => {
        signal.addEventListener('abort', () => {
          staleSignalAborted = true
        })
        return staleDeferred.promise
      },
    },
  }).catch(() => null)

  const freshSync = await syncWalletAfterOrder(
    USER_A,
    { reason: 'p2p' },
    {
      walletDeps: {
        getOwnerId: () => USER_A,
        fetchOverview: async () => makeWallet(USER_A, '40000', '0', '40000'),
      },
      ledgerDeps: {
        getOwnerId: () => USER_A,
        fetchLedgerPage: async () => makeLedgerPage('p2p_1', '60000', '40000'),
      },
    }
  )

  assert.equal(staleSignalAborted, true, 'stale in-flight GET must be aborted by force refresh')
  assert.equal(freshSync.walletSynced, true)

  // Stale request resolves late with 100k -> MUST NOT overwrite 40k!
  staleDeferred.resolve(makeWallet(USER_A, '100000', '0', '100000'))
  await stalePromise
  assert.equal(getWalletState(USER_A).data?.balance, '40000', 'late stale response must never overwrite fresh balance')

  // 3B. Overlapping mutations -> running + pendingResync runs strictly 1 trailing pass (upgrading scope to wallet-and-ledger)
  const pass1Deferred = createDeferred<WalletOverviewData>()
  let overviewCalls = 0
  let ledgerCalls = 0

  const sync1 = syncWalletAfterOrder(
    USER_A,
    { reason: 'hold' }, // wallet-only
    {
      walletDeps: {
        getOwnerId: () => USER_A,
        fetchOverview: async () => {
          overviewCalls += 1
          if (overviewCalls === 1) return pass1Deferred.promise
          return makeWallet(USER_A, '25000', '0', '25000')
        },
      },
      ledgerDeps: {
        getOwnerId: () => USER_A,
        fetchPage: async () => {
          ledgerCalls += 1
          return makeLedgerPage('p2p_final', '15000', '25000')
        },
      },
    }
  )

  // While pass 1 is running, two overlapping signals arrive: p2p (wallet-and-ledger) then release (wallet-only)
  const sync2 = syncWalletAfterOrder(USER_A, { reason: 'p2p' })
  const sync3 = syncWalletAfterOrder(USER_A, { reason: 'release' })

  pass1Deferred.resolve(makeWallet(USER_A, '40000', '15000', '25000'))
  const [r1, r2, r3] = await Promise.all([sync1, sync2, sync3])

  assert.equal(overviewCalls, 2, 'multiple overlapping calls must coalesce into at most 1 trailing pass')
  assert.equal(ledgerCalls, 1, 'trailing pass must upgrade scope to wallet-and-ledger')
  assert.equal(r1.walletSynced, true)
  assert.equal(r2.scope, 'wallet-and-ledger')
  assert.equal(r3.scope, 'wallet-and-ledger')
  assert.equal(getWalletState(USER_A).data?.balance, '25000')
})

// ============================================================================
// 4. T24 — Multi-Filter Ledger Invalidation
// ============================================================================

test('4. T24: wallet-and-ledger sync refreshes subscribed bucket and invalidates unsubscribed sibling buckets', async () => {
  clearWalletCache()

  const initialDeps = {
    getOwnerId: () => USER_A,
    fetchPage: async (params: { direction?: string }) =>
      makeLedgerPage(`old_${params.direction ?? 'all'}`, '50000', '50000'),
  }

  // Populate all 3 buckets: 'all', 'in', 'out'
  await fetchLedgerInitial(USER_A, { filter: 'all', deps: initialDeps })
  await fetchLedgerInitial(USER_A, { filter: 'in', deps: initialDeps })
  await fetchLedgerInitial(USER_A, { filter: 'out', deps: initialDeps })

  assert.equal(getLedgerBucketState(USER_A, 'all').items[0]?.id, 'old_all')
  assert.equal(getLedgerBucketState(USER_A, 'in').items[0]?.id, 'old_CREDIT')
  assert.equal(getLedgerBucketState(USER_A, 'out').items[0]?.id, 'old_DEBIT')

  // Subscribe only to 'out' (simulating user viewing 'Tiền ra')
  const unsubOut = subscribeLedgerBucket(USER_A, 'out', () => {})

  await syncWalletAfterOrder(
    USER_A,
    { reason: 'refund' },
    {
      walletDeps: {
        getOwnerId: () => USER_A,
        fetchOverview: async () => makeWallet(USER_A, '150000', '0', '150000'),
      },
      ledgerDeps: {
        getOwnerId: () => USER_A,
        fetchPage: async (params) =>
          makeLedgerPage(`fresh_${params.direction ?? 'all'}`, '100000', '150000'),
      },
    }
  )

  // Subscribed 'out' bucket was refreshed immediately
  assert.equal(getLedgerBucketState(USER_A, 'out').items[0]?.id, 'fresh_DEBIT')
  // Unsubscribed sibling buckets 'all' and 'in' were invalidated (status: 'idle', items: []) so next switch fetches fresh
  assert.equal(getLedgerBucketState(USER_A, 'all').status, 'idle')
  assert.equal(getLedgerBucketState(USER_A, 'all').items.length, 0)
  assert.equal(getLedgerBucketState(USER_A, 'in').status, 'idle')
  assert.equal(getLedgerBucketState(USER_A, 'in').items.length, 0)

  unsubOut()
})

// ============================================================================
// 5. T27 — Non-Destructive Sync Failure & Contract A8 Invariant Guard
// ============================================================================

test('5. T27: network error and A8 invariant violation preserve valid cached balance without throwing to caller', async () => {
  clearWalletCache()

  // Seed valid cache (balance 300k, held 50k, available 250k)
  await fetchWallet(USER_A, {
    deps: {
      getOwnerId: () => USER_A,
      fetchOverview: async () => makeWallet(USER_A, '300000', '50000', '250000'),
    },
  })
  assert.equal(getWalletState(USER_A).data?.availableBalance, '250000')

  // 5A. Network 500 error during sync -> never throws, walletSynced: false, stalePreserved: true, cache intact
  const netFail = await syncWalletAfterOrder(
    USER_A,
    { reason: 'topup' },
    {
      walletDeps: {
        getOwnerId: () => USER_A,
        fetchOverview: async () => {
          throw new ApiError(500, 'INTERNAL_ERROR', 'Server down')
        },
      },
      ledgerDeps: {
        getOwnerId: () => USER_A,
        fetchLedgerPage: async () => {
          throw new ApiError(500, 'INTERNAL_ERROR', 'Server down')
        },
      },
    }
  )
  assert.equal(netFail.walletSynced, false)
  assert.equal(netFail.ledgerSynced, false)
  assert.equal(netFail.stalePreserved, true)
  assert.equal(getWalletState(USER_A).data?.balance, '300000', 'valid cache must be preserved on refresh error')
  assert.equal(getWalletState(USER_A).data?.availableBalance, '250000')

  // 5B. A8 invariant violation (balance 500k - held 100k !== available 450k) -> rejected, old cache preserved!
  const corrupted = makeWallet(USER_A, '500000', '100000', '450000')
  assert.equal(isWalletBalanceInvariantValid(corrupted), false)
  assert.equal(isWalletBalanceInvariantValid(makeWallet(USER_A, '500000', '100000', '400000')), true)

  const a8Fail = await syncWalletAfterOrder(
    USER_A,
    { reason: 'hold' },
    {
      walletDeps: {
        getOwnerId: () => USER_A,
        fetchOverview: async () => corrupted,
      },
    }
  )
  assert.equal(a8Fail.walletSynced, false)
  assert.equal(a8Fail.stalePreserved, true)
  assert.equal(getWalletState(USER_A).data?.balance, '300000', 'corrupted A8 response must never enter cache')
})

// ============================================================================
// 6. C06 — Session Isolation, Abort & No Stale Sync Emission on Account Switch / Logout
// ============================================================================

test('6. C06: switching ownerId or calling clearWalletCache/invalidateWalletAndLedger mid-sync aborts, evicts old owner, and suppresses stale events', async () => {
  clearWalletCache()
  const eventsA: WalletSyncResult[] = []
  const unsubA = subscribeWalletSync(USER_A, (ev) => eventsA.push(ev))

  const slowA = createDeferred<WalletOverviewData>()
  let signalAborted = false

  const syncA = syncWalletAfterOrder(
    USER_A,
    { reason: 'hold' },
    {
      walletDeps: {
        getOwnerId: () => USER_A,
        fetchOverview: async (_id, signal) => {
          signal.addEventListener('abort', () => {
            signalAborted = true
          })
          return slowA.promise
        },
      },
    }
  )

  // Logout / clearWalletCache mid-flight
  clearWalletCache()
  assert.equal(signalAborted, true, 'clearWalletCache must abort in-flight sync')

  slowA.resolve(makeWallet(USER_A, '999000', '0', '999000'))
  const resA = await syncA
  assert.equal(resA.walletSynced, false)
  assert.equal(hasWalletInRam(USER_A), false)
  assert.equal(eventsA.length, 0, 'cancelled session must not emit subscribeWalletSync event')

  // Owner switch: USER_B loads wallet -> USER_A is evicted from RAM
  await fetchWallet(USER_A, {
    deps: { getOwnerId: () => USER_A, fetchOverview: async () => makeWallet(USER_A, '100000', '0', '100000') },
  })
  assert.equal(hasWalletInRam(USER_A), true)

  await fetchWallet(USER_B, {
    deps: { getOwnerId: () => USER_B, fetchOverview: async () => makeWallet(USER_B, '200000', '0', '200000') },
  })
  assert.equal(hasWalletInRam(USER_A), false, 'USER_A must be evicted when USER_B accesses wallet store')
  assert.equal(hasWalletInRam(USER_B), true)

  invalidateWalletAndLedger(USER_B)
  assert.equal(hasWalletInRam(USER_B), false)

  unsubA()
})

// ============================================================================
// 7. Static Audit (Stripping Comments & String Literals First)
// ============================================================================

function stripCommentsAndStrings(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .replace(/'(?:\\.|[^'\\])*'/g, "''")
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/`(?:\\.|[^`\\])*`/g, '``')
}

test('7. Static Audit: wallet & payment logic modules have no Number()/parseFloat()/parseInt()/toFixed(), no static lib/api imports, and no console.*', () => {
  const currentDir = path.dirname(fileURLToPath(import.meta.url))
  const walletDir = path.resolve(currentDir, '../apps/mobile/src/features/wallet')
  const paymentDir = path.resolve(currentDir, '../apps/mobile/src/features/payment')

  const pureLogicFiles = [
    path.join(walletDir, 'wallet.query.ts'),
    path.join(walletDir, 'wallet.sync.ts'),
    path.join(walletDir, 'ledger.query.ts'),
    path.join(paymentDir, 'payment.query.ts'),
  ]

  for (const filePath of pureLogicFiles) {
    const raw = fs.readFileSync(filePath, 'utf8')
    const stripped = stripCommentsAndStrings(raw)
    const name = path.basename(filePath)

    assert.equal(
      /\b(?:Number|parseFloat|parseInt)\s*\(/.test(stripped),
      false,
      `${name} must not call Number(), parseFloat(), or parseInt()`
    )
    assert.equal(
      /\.toFixed\s*\(/.test(stripped),
      false,
      `${name} must not call .toFixed()`
    )
    assert.equal(
      /^\s*import\s+.*from\s+['"][^'"]*(?:lib\/api|sessionStore)['"]/m.test(raw),
      false,
      `${name} must not statically import lib/api or sessionStore`
    )
    assert.equal(
      /\bconsole\.(?:log|info|warn|error|debug)\s*\(/.test(stripped),
      false,
      `${name} must not call console.*`
    )
  }
})
