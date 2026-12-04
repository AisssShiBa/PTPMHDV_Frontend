import type { KnownUtilityStatus } from './types'

export const utilityStatusView: Record<KnownUtilityStatus, { label: string; tone: 'neutral' | 'success' | 'warning' | 'error' }> = {
  PENDING_PAYMENT: { label: 'Đang xử lý', tone: 'warning' },
  PAID: { label: 'Đang xử lý', tone: 'warning' },
  PROVIDER_PENDING: { label: 'Đang xử lý nhà cung cấp', tone: 'warning' },
  SUCCESS: { label: 'Thành công', tone: 'success' },
  FAILED: { label: 'Thất bại', tone: 'error' },
  REFUND_REQUESTED: { label: 'Đã yêu cầu hoàn tiền', tone: 'warning' },
  REFUNDED: { label: 'Đã hoàn tiền', tone: 'success' },
  REFUND_FAILED: { label: 'Hoàn tiền thất bại', tone: 'error' },
}

export function getUtilityStatusView(status: string): { label: string; tone: 'neutral' | 'success' | 'warning' | 'error' } {
  if (Object.prototype.hasOwnProperty.call(utilityStatusView, status)) return utilityStatusView[status as KnownUtilityStatus]
  return { label: 'Đang cập nhật', tone: 'neutral' }
}

export function isTerminalUtilityStatus(status: string): boolean {
  return status === 'SUCCESS' || status === 'FAILED' || status === 'REFUNDED' || status === 'REFUND_FAILED'
}
