export type KnownUtilityStatus = 'PENDING_PAYMENT' | 'PAID' | 'PROVIDER_PENDING' | 'SUCCESS' | 'FAILED' | 'REFUND_REQUESTED' | 'REFUNDED' | 'REFUND_FAILED'
export type UtilityStatus = KnownUtilityStatus | (string & {})
export type UtilitySnapshot = { orderId: string; type: 'TELCO_TOPUP' | 'BILL_PAY'; status: UtilityStatus; amount: string; discountAmount: string; target: string; providerCode: string | null; providerRef: string | null; paymentId: string | null; failureReason: string | null; createdAt: string; updatedAt: string }
export type UtilitiesView = 'phone' | 'bill' | 'result'
