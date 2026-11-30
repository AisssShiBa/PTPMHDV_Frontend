export type TopupStatus = 'PENDING' | 'PROCESSING' | 'APPROVED' | 'REJECTED' | 'FAILED' | 'EXPIRED'
export type CashOutStatus = 'REQUESTED' | 'HOLDING' | 'PAYOUT_PENDING' | 'SUCCEEDED' | 'FAILED'
export type FundingSnapshot = { topup: { id: string; amount: string; code: string; status: TopupStatus; expiresAt: string }; cashout: { id: string; amount: string; destination: string | null; status: CashOutStatus; failureReason: string | null } }
export type FundingView = 'topup' | 'topup-result' | 'cashout' | 'cashout-result'
