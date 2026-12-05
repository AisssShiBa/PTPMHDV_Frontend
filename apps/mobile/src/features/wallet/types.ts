import type { WalletMeResponse, LedgerResponse } from '@finvault/api-client'
import type { WalletHistoryGroup } from './WalletHistory'
import type { WalletTransactionDetailData } from './WalletTransactionDetail'

export interface WalletPreviewEntry {
  id: string
  type: string
  direction: 'IN' | 'OUT' | 'CREDIT' | 'DEBIT'
  amount: string
  balanceAfter: string
  description?: string
  referenceId?: string
  counterpartMasked?: string
  createdAt: string
}

export interface WalletSnapshot {
  wallet: Pick<WalletMeResponse, 'userId' | 'balance' | 'heldBalance' | 'availableBalance' |
    'status' | 'kycTier' | 'dailyLimit' | 'dailyUsed' | 'monthlyLimit' | 'monthlyUsed'> & { walletId: string }
  ledger: { entries: WalletPreviewEntry[]; nextCursor: string | null }
}

export type WalletView = 'overview' | 'history' | 'detail'

/**
 * Raw wire DTO returned by Backend GET /api/wallets/me
 * Reference: k01-wire-contract-wallet-payment.md (Contract C01)
 */
export interface WalletWireDto {
  id: number
  userId: string
  balance: string
  heldBalance: string
  availableBalance: string
  currency: string
  status: 'ACTIVE' | 'LOCKED' | string
  kycTier: number
  dailyLimit?: string
  dailyUsed?: string
  monthlyLimit?: string
  monthlyUsed?: string
  createdAt?: string
  updatedAt?: string
}

/**
 * Limit summary calculated with BigInt precision
 */
export interface WalletLimitSummary {
  dailyLimit: string | null
  dailyUsed: string | null
  dailyRemaining: string | null
  monthlyLimit: string | null
  monthlyUsed: string | null
  monthlyRemaining: string | null
}

/**
 * Clean UI Domain Model mapped for Mobile Overview
 */
export interface WalletOverviewData {
  walletId: string
  userId: string
  balance: string
  heldBalance: string
  availableBalance: string
  currency: string
  status: 'ACTIVE' | 'LOCKED'
  kycTier: number
  limits: WalletLimitSummary
  updatedAt?: string
}

export type WalletOverviewStatus = 'loading' | 'success' | 'empty' | 'error'

export interface WalletDisplayRow {
  label: string
  value: string
}

/**
 * Pure state model representing the wallet overview
 * Used by computeWalletOverviewState for isolated unit testing
 */
export interface WalletOverviewState {
  status: WalletOverviewStatus
  data: WalletOverviewData | null
  errorMessage: string
  displayRows: readonly WalletDisplayRow[]
}

/**
 * Ledger wire & domain types (Contract C02 & C06 - Task K03)
 */
export type LedgerDirection = 'CREDIT' | 'DEBIT'

export type KnownLedgerTransferType =
  | 'TOPUP'
  | 'PAYMENT'
  | 'REFUND'
  | 'P2P_TRANSFER'
  | 'ADJUSTMENT'

export type LedgerFilter = 'all' | 'in' | 'out'

export interface LedgerEntryDto {
  id: string
  transactionId: string
  transferType: string
  direction: LedgerDirection
  amount: string
  balanceAfter: string
  referenceId: string
  note: string | null
  createdAt: string
}

export interface LedgerPageDto {
  items: LedgerEntryDto[]
  nextCursor: string | null
}

export type LedgerListStatus = 'idle' | 'loading' | 'success' | 'empty' | 'error'

export interface LedgerBucketState {
  status: LedgerListStatus
  items: readonly LedgerEntryDto[]
  nextCursor: string | null
  loadingMore: boolean
  errorMessage: string
  loadMoreError: string
  epoch: number
}

export interface LedgerHistoryViewModel {
  status: 'loading' | 'success' | 'empty' | 'no-results' | 'error'
  groups: readonly WalletHistoryGroup[]
  hasMore: boolean
  loadingMore: boolean
  errorMessage: string
  loadMoreError: string
  searchLimitedToLoaded: boolean
  pendingAvailable: false
}

export interface LedgerDetailViewModel {
  status: 'loading' | 'success' | 'empty' | 'error'
  data: WalletTransactionDetailData | null
  errorMessage: string
}

export type WalletSyncReason =
  | 'topup'
  | 'cashout'
  | 'p2p'
  | 'merchant'
  | 'utility'
  | 'refund'
  | 'kyc'
  | 'hold'
  | 'release'
  | 'manual'

export type WalletSyncScope = 'wallet-only' | 'wallet-and-ledger'

export interface WalletSyncRequest {
  reason: WalletSyncReason
  scope?: WalletSyncScope
  referenceId?: string
}

export interface WalletSyncResult {
  ownerId: string
  reason: WalletSyncReason
  scope: WalletSyncScope
  walletSynced: boolean
  ledgerSynced: boolean
  stalePreserved: boolean
  syncedAt: number
}

export type { LedgerResponse }
