import { formatVnd } from '@/lib/format'
import type {
  UserVoucherStatus,
  Voucher,
  VoucherPaymentType,
  VoucherStatus
} from '../types/voucher.types'

const PAYMENT_TYPE_LABELS: Record<VoucherPaymentType, string> = {
  MERCHANT_QR: 'Thanh toán QR cửa hàng',
  PHONE_TOPUP: 'Nạp tiền điện thoại',
  BILL_PAYMENT: 'Thanh toán hóa đơn',
  CARD_TOPUP: 'Mua thẻ cào',
  BUS_TICKET: 'Vé xe khách',
  MOVIE_TICKET: 'Vé xem phim',
  TRAIN_TICKET: 'Vé tàu hỏa'
}

export function getPaymentTypeLabel(type: string): string {
  return (PAYMENT_TYPE_LABELS as Record<string, string>)[type] ?? type
}

export function formatApplicableTypes(types: string[]): string {
  if (!types || types.length === 0) {
    return 'Mọi dịch vụ (trừ chuyển tiền P2P)'
  }
  return types.map(getPaymentTypeLabel).join(', ')
}

export function formatVoucherDiscount(
  voucher: Pick<Voucher, 'discountType' | 'discountValue' | 'maxDiscountAmount'>
): string {
  if (voucher.discountType === 'FIXED') {
    return `Giảm ${formatVnd(voucher.discountValue)}`
  }
  if (voucher.maxDiscountAmount) {
    return `Giảm ${voucher.discountValue}% (tối đa ${formatVnd(voucher.maxDiscountAmount)})`
  }
  return `Giảm ${voucher.discountValue}%`
}

export function getUserVoucherStatusLabel(status: UserVoucherStatus): string {
  switch (status) {
    case 'CLAIMED':
      return 'Có thể dùng'
    case 'RESERVED':
      return 'Đang giữ'
    case 'USED':
      return 'Đã dùng'
    case 'EXPIRED':
      return 'Hết hạn'
  }
}

export function getVoucherStatusLabel(status: VoucherStatus): string {
  return status === 'ACTIVE' ? 'Đang hoạt động' : 'Đang tạm dừng'
}

export function computeQuotaPercent(usedCount: number, totalQuota: number): number {
  if (totalQuota <= 0) return 0
  const pct = Math.floor((usedCount * 100) / totalQuota)
  return Math.max(0, Math.min(100, pct))
}
