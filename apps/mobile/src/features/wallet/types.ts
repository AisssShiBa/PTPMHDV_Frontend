import type { WalletMeResponse } from '@finvault/api-client'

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
