import type { WalletMeResponse, LedgerResponse } from '@finvault/api-client'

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
