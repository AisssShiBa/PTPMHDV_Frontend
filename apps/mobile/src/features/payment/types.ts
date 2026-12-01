import type { P2pQuoteResponse, PaymentRecordResponse, RecipientLookupResponse } from '@finvault/api-client'
export type TransferDraft = { recipient: string; amount: string; note: string }
export interface PaymentSnapshot {
  recipient: RecipientLookupResponse
  quote: Pick<P2pQuoteResponse, 'amount' | 'expiresAt'> & { fee: string }
  payment: Pick<PaymentRecordResponse, 'id' | 'status' | 'amount' | 'createdAt'> & { fee: string; note: string }
}
export type PaymentView = 'transfer' | 'quote' | 'confirm' | 'result'
