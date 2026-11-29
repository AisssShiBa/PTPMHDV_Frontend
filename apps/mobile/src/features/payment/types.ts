import type { P2pQuoteResponse, PaymentRecordResponse, RecipientLookupResponse } from '@finvault/api-client'
export type TransferDraft = { recipient: string; amount: string; note: string }
export type PaymentSnapshot = { recipient: RecipientLookupResponse; quote: P2pQuoteResponse; payment: PaymentRecordResponse }
export type PaymentView = 'transfer' | 'quote' | 'confirm' | 'result'
