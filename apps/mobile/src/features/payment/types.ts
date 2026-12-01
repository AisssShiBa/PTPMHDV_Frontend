import type {
  P2pQuoteResponse,
  PaymentRecordResponse,
  PaymentStatus,
  RecipientLookupResponse,
} from '@finvault/api-client'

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

/**
 * Shared PIN verification contract for D05 integration (Contract C05 & C07).
 * amount is guaranteed to be a canonical positive integer VND string (/^[1-9]\d*$/) without .00.
 */
export interface PaymentPinRequest {
  requestId: string
  paymentId: string
  amount: string
  recipientMaskedName: string
  fee: string
  totalDebit: string
  holdExpiresAt: string | null
}

export interface PaymentPinHandlers {
  submitToken: (transactionToken: string) => void
  cancel: () => void
}

export type PaymentStatusCategory = 'success' | 'processing' | 'closed' | 'unknown'

/**
 * Validated wire DTO from POST /api/payments/p2p/checkout.
 */
export interface P2pCheckoutWireDto {
  id: string
  status: string
  holdExpiresAt: string | null
  replayed: boolean
  amount?: string
  userId?: string
  destinationUserId?: string | null
}

/**
 * Adapted active checkout hold data with clock-skew-safe holdDeadline (ms).
 */
export interface P2pCheckoutData {
  id: string
  status: string
  amount: string
  holdExpiresAt: string | null
  holdDeadline: number | null
  receivedAt: number
  replayed: boolean
}

/**
 * Validated wire DTO from GET /api/payments/:id (and confirm response when full record returned).
 */
export interface PaymentRecordDto {
  id: string
  userId: string
  status: string
  amount: string
  destinationUserId: string | null
  workflow?: string
  failureCode: string | null
  failureReason: string | null
  holdExpiresAt: string | null
  createdAt: string
  updatedAt: string
}

/**
 * Snapshot of the user's confirmed transfer intent captured at checkout time (Contract C05).
 * Preserves maskedName, note, fee, and totalDebit across retries and onto the final receipt.
 */
export interface CheckoutIntentSnapshot {
  ownerId: string
  destinationUserId: string
  recipientMaskedName: string
  amount: string
  fee: string
  totalDebit: string
  note: string
  intentSignature: string
}

export type CheckoutAttemptPhase =
  | 'idle'
  | 'submitting'
  | 'ready'
  | 'unknown'
  | 'rejected'
  | 'contract-error'

export interface CheckoutAttemptSnapshot {
  idempotencyKey: string | null
  intentSignature: string | null
  intentSnapshot: CheckoutIntentSnapshot | null
  phase: CheckoutAttemptPhase
  payment: P2pCheckoutData | null
  errorMessage: string
}

export type PaymentExecutionPhase =
  | 'idle'
  | 'awaiting-pin'
  | 'confirming'
  | 'checking'
  | 'unknown'
  | 'pin-required'
  | 'completed'

export interface PaymentExecutionSnapshot {
  paymentId: string | null
  phase: PaymentExecutionPhase
  activePinRequestId: string | null
  consumedRequestCount: number
  record: PaymentRecordDto | null
  errorMessage: string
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
  checkoutAttempt: CheckoutAttemptSnapshot
  execution: PaymentExecutionSnapshot
  lookupEpoch: number
  quoteEpoch: number
  executionEpoch: number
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
  lockedByPendingTransfer: boolean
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
  checkoutPhase: CheckoutAttemptPhase
  checkoutError: string
  quoteCooldownSeconds: number
  canRefreshQuote: boolean
  canSubmitQuote: boolean
  submittingCheckout: boolean
  handoff: P2pQuoteHandoff | null
  rows: readonly { label: string; value: string }[]
}

export interface ConfirmPaymentViewModel {
  phase:
    | 'missing'
    | 'awaiting-pin'
    | 'awaiting-d05'
    | 'pin-required'
    | 'confirming'
    | 'checking'
    | 'contract-error'
  paymentId: string
  recipientMaskedName: string
  amountLabel: string
  feeLabel: string
  totalDebitLabel: string
  note: string
  holdRemainingSeconds: number
  errorMessage: string
  canOpenPin: boolean
  pinRequest: PaymentPinRequest | null
  rows: readonly { label: string; value: string }[]
}

export type ReceiptTone = 'success' | 'warning' | 'error' | 'neutral'

export interface PaymentReceiptViewModel {
  hasReceipt: boolean
  paymentId: string
  rawStatus: string
  category: PaymentStatusCategory
  tone: ReceiptTone
  badgeLabel: string
  title: string
  message: string
  amountHeadline: string
  recipientMaskedName: string
  timeLabel: string
  rows: readonly { label: string; value: string }[]
  canCheckStatus: boolean
  checkingStatus: boolean
  canStartNewTransfer: boolean
}

export type { PaymentStatus }
