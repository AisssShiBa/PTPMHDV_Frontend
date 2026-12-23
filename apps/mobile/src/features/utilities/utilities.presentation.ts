import type { UtilityOrderDto } from './utility.schema'
import { formatVnd } from '../../lib/money'

// TEMP(contract-gap): the backend currently accepts only these fixed top-up denominations.
export const TOPUP_DENOMINATIONS = ['10000', '20000', '50000', '100000', '200000', '500000'] as const

// TEMP(contract-gap): provider discovery is not available; values are demo inputs for the sandbox lookup.
export const BILL_PROVIDERS = [
  { code: 'EVN', name: 'Điện' },
  { code: 'WATER', name: 'Nước' },
  { code: 'INTERNET', name: 'Internet' },
] as const

export function normalizeVietnamesePhone(phone: string): string {
  const trimmed = phone.trim()
  const normalized = trimmed.startsWith('+84') ? `0${trimmed.slice(3)}` : trimmed
  return /^(0)(3|5|7|8|9)\d{8}$/.test(normalized) ? normalized : ''
}

export function isValidVietnamesePhone(phone: string): boolean {
  return /^(0|\+84)(3|5|7|8|9)\d{8}$/.test(phone.trim())
}

export function utilityErrorMessage(error: unknown): string {
  const code = error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    ? error.code
    : ''

  switch (code) {
    case 'INVALID_PHONE':
      return 'Số điện thoại chưa đúng định dạng. Hãy nhập số di động Việt Nam bắt đầu bằng 0 hoặc +84.'
    case 'INVALID_AMOUNT':
      return 'Mệnh giá không còn được hỗ trợ. Hãy chọn lại một mệnh giá trong danh sách.'
    case 'BILL_AMOUNT_MISMATCH':
      return 'Số tiền hóa đơn đã thay đổi. Hãy tra cứu lại trước khi thanh toán.'
    case 'INVALID_CUSTOMER_CODE':
      return 'Mã khách hàng chưa đúng định dạng. Hãy kiểm tra mã và thử lại.'
    case 'BILL_NOT_FOUND':
      return 'Không tìm thấy hóa đơn cho mã khách hàng này.'
    case 'BILL_ALREADY_PAID':
      return 'Hóa đơn kỳ hiện tại đã được thanh toán. Vui lòng đợi kỳ tiếp theo.'
    case 'PROVIDER_TIMEOUT':
    case 'UPSTREAM_UNAVAILABLE':
      return 'Nhà cung cấp đang tạm thời không phản hồi. Hãy thử lại sau.'
    case 'INSUFFICIENT_BALANCE':
    case 'INSUFFICIENT_FUNDS':
      return 'Số dư ví không đủ để thanh toán.'
    case 'LIMIT_EXCEEDED':
      return 'Giao dịch vượt hạn mức hiện tại.'
    case 'PIN_INVALID':
    case 'INVALID_PIN':
      return 'Mã PIN không đúng. Vui lòng nhập lại.'
    case 'PIN_LOCKED':
      return 'Mã PIN đã bị tạm khóa do nhập sai nhiều lần. Vui lòng thử lại sau.'
    case 'TXN_TOKEN_EXPIRED':
    case 'TRANSACTION_TOKEN_EXPIRED':
      return 'Mã xác thực đã hết hạn. Vui lòng nhập lại PIN để xác thực giao dịch.'
    case 'TXN_TOKEN_REUSED':
      return 'Mã xác thực đã được sử dụng. Hãy kiểm tra trạng thái đơn, không xác nhận lại.'
    case 'PAYMENT_EXPIRED':
      return 'Giao dịch đã hết hạn. Hãy kiểm tra trạng thái đơn.'
    case 'CHECKOUT_NOT_CREATED':
      return 'Chưa tạo được yêu cầu thanh toán. Hãy kiểm tra trạng thái trước khi thử lại.'
    case 'VALIDATION_ERROR':
      return 'Thông tin chưa hợp lệ. Hãy kiểm tra lại các trường đã nhập.'
    default:
      if (code.startsWith('IDEMPOTENCY_KEY_')) {
        return 'Yêu cầu thanh toán đã được gửi trước đó. Hãy kiểm tra trạng thái đơn thay vì tạo đơn mới.'
      }
      return 'Không thể hoàn tất thao tác tiện ích. Vui lòng thử lại.'
  }
}

export function formatUtilityDiscount(order: Pick<UtilityOrderDto, 'discountAmount'>): string {
  return formatVnd(order.discountAmount.replace(/\.00$/, ''))
}

export function utilityFailureMessage(reason: string | null | undefined): string {
  if (reason === 'PROVIDER_REJECTED') return 'Nhà cung cấp từ chối yêu cầu tiện ích.'
  if (reason === 'CHECKOUT_NOT_CREATED') return 'Chưa tạo được yêu cầu thanh toán.'
  return reason ? 'Đơn tiện ích thất bại. Chi tiết lỗi đã được ẩn.' : 'Đơn tiện ích thất bại.'
}

export function formatUtilityTimestamp(value: string): string {
  const timestamp = Date.parse(value)
  if (!Number.isFinite(timestamp)) return 'Chưa có thời gian giao dịch'
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(timestamp)
}

export type UtilityResultPresentation = {
  title: string
  description: string
  tone: 'neutral' | 'success' | 'warning' | 'error'
  action: 'home' | 'retry' | 'wait'
}

export function getUtilityResultPresentation(order: UtilityOrderDto | null): UtilityResultPresentation {
  if (!order) {
    return {
      title: 'Đang cập nhật',
      description: 'Chưa nhận được trạng thái đơn hàng.',
      tone: 'neutral',
      action: 'wait',
    }
  }

  switch (order.status) {
    case 'PENDING_PAYMENT':
    case 'PAID':
      return {
        title: 'Đang xử lý',
        description: 'Đơn tiện ích đang được xử lý. Chưa thể xác nhận thành công.',
        tone: 'warning',
        action: 'wait',
      }
    case 'PROVIDER_PENDING':
      return {
        title: 'Đang xử lý nhà cung cấp',
        description: 'Nhà cung cấp đang xử lý yêu cầu. Không thanh toán lại khi chưa rõ kết quả.',
        tone: 'warning',
        action: 'wait',
      }
    case 'SUCCESS':
      return { title: 'Thành công', description: 'Đơn tiện ích đã hoàn tất.', tone: 'success', action: 'home' }
    case 'FAILED':
      return {
        title: 'Thất bại',
        description: utilityFailureMessage(order.failureReason),
        tone: 'error',
        action: 'retry',
      }
    case 'REFUNDED':
      return { title: 'Đã hoàn tiền vào ví', description: 'Máy chủ đã xác nhận khoản hoàn tiền.', tone: 'success', action: 'home' }
    case 'REFUND_REQUESTED':
      return { title: 'Đang xử lý hoàn tiền', description: 'Yêu cầu hoàn tiền đã được tiếp nhận, chưa xác nhận tiền đã về ví.', tone: 'warning', action: 'wait' }
    case 'REFUND_FAILED':
      return { title: 'Hoàn tiền thất bại', description: 'Chưa xác nhận khoản tiền đã trở lại ví.', tone: 'error', action: 'wait' }
    default:
      return { title: 'Đang cập nhật', description: 'Trạng thái đơn hàng chưa được hỗ trợ.', tone: 'neutral', action: 'wait' }
  }
}
