import type { P2pQuoteResponse, PaymentRecordResponse, RecipientLookupResponse } from '@finvault/api-client'

export type TransferDraft = {
  recipient: string
  amount: string
  note: string
}

export interface PaymentSnapshot {
  recipient: RecipientLookupResponse
  quote: Pick<P2pQuoteResponse, 'amount' | 'expiresAt'> & { fee: string }
  payment: Pick<PaymentRecordResponse, 'id' | 'status' | 'amount' | 'createdAt'> & {
    fee: string
    note: string
  }
}

export type PaymentView = 'transfer' | 'quote' | 'confirm' | 'result'

/**
 * Verified recipient resolved via GET /api/users/lookup (Contract C06).
 * authUserId is the sole identifier passed as destinationUserId.
 */
export interface VerifiedRecipient {
  authUserId: string
  maskedName: string
  matchedQuery: string
}

/**
 * Raw validated DTO from POST /api/payments/p2p/quote (Contract C07).
 */
export interface P2pQuoteWireDto {
  destinationUserId: string
  amount: string
  fee: string
  expiresAt: string
}

/**
 * Adapted P2pQuote domain model with BigInt totalDebit and clock-skew-safe deadline (ms).
 */
export interface P2pQuoteData {
  destinationUserId: string
  amount: string
  fee: string
  totalDebit: string
  expiresAt: string
  receivedAt: number
  deadline: number
  clockSkewAdjusted: boolean
}

/**
 * Clean handoff contract from K04 (form + quote) to Đạt (C05/D04/D05) & K05 (checkout + PIN + confirm).
 * Never contains PIN, tokens, or Idempotency-Key.
 */
export interface P2pQuoteHandoff {
  ownerId: string
  destinationUserId: string
  recipientMaskedName: string
  amount: string
  fee: string
  totalDebit: string
  note: string
  expiresAt: string
}

export type LookupStateStatus = 'idle' | 'searching' | 'found' | 'error'
export type QuoteStateStatus = 'idle' | 'quoting' | 'valid' | 'expired' | 'invalidated' | 'error'

export interface LiveTransferDraft {
  recipientQuery: string
  amount: string
  note: string
}

export interface PaymentFlowSnapshot {
  ownerId: string | null
  draft: LiveTransferDraft
  availableBalance: string | null
  recipient: VerifiedRecipient | null
  lookupStatus: LookupStateStatus
  lookupError: string
  lookupCooldownUntil: number
  quote: P2pQuoteData | null
  quoteStatus: QuoteStateStatus
  quoteError: string
  quoteCooldownUntil: number
  lookupEpoch: number
  quoteEpoch: number
}

export interface TransferEntryViewModel {
  availableBalanceLabel: string | null
  recipientQuery: string
  recipientQueryError: string
  lookupStatus: LookupStateStatus
  lookupError: string
  lookupCooldownSeconds: number
  canLookup: boolean
  recipient: VerifiedRecipient | null
  amount: string
  amountError: string
  note: string
  noteError: string
  quoteError: string
  quoteCooldownSeconds: number
  quoting: boolean
  canRequestQuote: boolean
}

export interface QuoteReviewViewModel {
  state: 'valid' | 'expired' | 'missing' | 'quoting'
  remainingSeconds: number
  recipientMaskedName: string
  amountLabel: string
  feeLabel: string
  totalDebitLabel: string
  note: string
  quoteError: string
  quoteCooldownSeconds: number
  canRefreshQuote: boolean
  canSubmitQuote: boolean
  handoff: P2pQuoteHandoff | null
  rows: readonly { label: string; value: string }[]
}
