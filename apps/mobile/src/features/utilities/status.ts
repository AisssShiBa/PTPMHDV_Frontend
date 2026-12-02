import type { UtilityStatus } from './types'

export const utilityStatusView: Record<UtilityStatus, { label: string; tone: 'neutral' | 'success' | 'warning' | 'error' }> = {
  PENDING_PAYMENT: { label: 'Chờ thanh toán', tone: 'warning' },
  PAID: { label: 'Đã thanh toán', tone: 'neutral' },
  PROVIDER_PENDING: { label: 'Đang xử lý nhà cung cấp', tone: 'warning' },
  SUCCESS: { label: 'Thành công', tone: 'success' },
  FAILED: { label: 'Thất bại', tone: 'error' },
  REFUND_REQUESTED: { label: 'Đã yêu cầu hoàn tiền', tone: 'warning' },
  REFUNDED: { label: 'Đã hoàn tiền', tone: 'success' },
  REFUND_FAILED: { label: 'Hoàn tiền thất bại', tone: 'error' },
}
