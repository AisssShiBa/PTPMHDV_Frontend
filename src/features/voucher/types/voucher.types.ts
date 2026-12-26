export type VoucherDiscountType = 'FIXED' | 'PERCENT'

export type VoucherStatus = 'ACTIVE' | 'PAUSED'

export type UserVoucherStatus = 'CLAIMED' | 'RESERVED' | 'USED' | 'EXPIRED'

export type VoucherPaymentType =
  | 'MERCHANT_QR'
  | 'PHONE_TOPUP'
  | 'BILL_PAYMENT'
  | 'CARD_TOPUP'
  | 'BUS_TICKET'
  | 'MOVIE_TICKET'
  | 'TRAIN_TICKET'

export const VOUCHER_PAYMENT_TYPES: readonly VoucherPaymentType[] = [
  'MERCHANT_QR',
  'PHONE_TOPUP',
  'BILL_PAYMENT',
  'CARD_TOPUP',
  'BUS_TICKET',
  'MOVIE_TICKET',
  'TRAIN_TICKET'
] as const

export interface Voucher {
  id: string
  code: string
  title: string
  discountType: VoucherDiscountType
  discountValue: string
  maxDiscountAmount: string | null
  minOrderAmount: string
  applicableTypes: string[]
  totalQuota: number
  usedCount: number
  remainingQuota: number
  perUserLimit: number
  startAt: string
  endAt: string
  status: VoucherStatus
}

export interface AvailableVoucher extends Voucher {
  isClaimedByMe: boolean
  claimedCountByMe: number
}

export interface VoucherEvaluation {
  eligible: boolean
  reason?: string
  errorCode?: string
  missingAmount?: string
  originalAmount: string
  discountAmount: string
  finalAmount: string
}

export interface UserVoucher {
  id: string
  userId: string
  voucherId: string
  status: UserVoucherStatus
  paymentId: string | null
  claimedAt: string
  usedAt: string | null
  voucher: Voucher
  eligible?: boolean
  reason?: string
  errorCode?: string
  missingAmount?: string
  originalAmount?: string
  discountAmount?: string
  finalAmount?: string
  evaluation?: VoucherEvaluation
}

export interface VoucherPreviewRequest {
  voucherCode: string
  paymentType: VoucherPaymentType
  amount: string
}

export type VoucherPreviewResponse = VoucherEvaluation

export interface AdminVoucherStats {
  claimedCount: number
  reservedCount: number
  usedCount: number
  expiredCount: number
}

export interface AdminVoucher extends Voucher {
  claimedCount?: number
  reservedCount?: number
  expiredCount?: number
  stats: AdminVoucherStats
}

export interface CreateAdminVoucherPayload {
  code: string
  title: string
  discountType: VoucherDiscountType
  discountValue: string
  maxDiscountAmount?: string | null
  minOrderAmount?: string
  applicableTypes?: VoucherPaymentType[]
  totalQuota: number
  perUserLimit?: number
  startAt: string
  endAt: string
}

export interface UpdateAdminVoucherStatusPayload {
  status: VoucherStatus
}

export interface MyVouchersQueryParams {
  status?: UserVoucherStatus
  paymentType?: VoucherPaymentType
  amount?: string
}

export interface AdminVouchersQueryParams {
  status?: VoucherStatus
  search?: string
}
