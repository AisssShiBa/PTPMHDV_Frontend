import type { WalletMeResponse, LedgerResponse } from '@finvault/api-client'
export type WalletSnapshot = { wallet: WalletMeResponse; ledger: LedgerResponse }
export type WalletView = 'overview' | 'history' | 'detail'
