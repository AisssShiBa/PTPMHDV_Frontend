import { ApiError } from '@finvault/api-client'
import { SessionStorageError } from './sessionStore'

const messages: Record<string, string> = {
  INVALID_CREDENTIALS: 'Tên đăng nhập hoặc mật khẩu không đúng. Vui lòng kiểm tra lại.',
  SESSION_EXPIRED: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  INVALID_REFRESH_TOKEN: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  INVALID_GATEWAY_TOKEN: 'Không thể xác thực phiên đăng nhập. Vui lòng thử lại.',
  TOO_MANY_REQUESTS: 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng đợi một lúc rồi thử lại.',
  NETWORK_ERROR: 'Không thể kết nối máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.',
  TIMEOUT: 'Máy chủ phản hồi quá lâu. Vui lòng thử lại.',
  VALIDATION_ERROR: 'Thông tin chưa hợp lệ. Vui lòng kiểm tra lại.',
  UNAUTHORIZED: 'Bạn cần đăng nhập lại để thực hiện thao tác này.',
  SESSION_CHANGED: 'Tài khoản đã thay đổi. Vui lòng thử lại.',
  QR_INVALID: 'Mã QR đăng nhập không hợp lệ. Hãy quét lại mã trên trang đăng nhập Web.',
  INVALID_NONCE: 'Mã QR không khớp. Hãy tạo mã mới trên Web rồi quét lại.',
  QR_EXPIRED: 'Mã QR đã hết hạn. Hãy tạo mã mới trên Web.',
  QR_ALREADY_PROCESSED: 'Mã QR đã được xử lý. Hãy kiểm tra cửa sổ Web hoặc tạo mã mới.',
  QR_CANCELLED: 'Đã hủy xác nhận đăng nhập.',
  QR_RESPONSE_INVALID: 'Chưa xác định kết quả. Hãy kiểm tra cửa sổ Web trước khi thử lại.',
  INVALID_PIN: 'Mã PIN giao dịch không đúng. Vui lòng nhập lại.',
  PIN_INVALID: 'Mã PIN giao dịch không đúng. Vui lòng nhập lại.',
  PIN_LOCKED: 'Mã PIN đã bị tạm khóa do nhập sai nhiều lần. Vui lòng thử lại sau.',
  PIN_NOT_SETUP: 'Bạn chưa thiết lập mã PIN giao dịch. Vui lòng cài đặt mã PIN trước.',
  RESET_CODE_INVALID: 'Mã xác nhận không đúng. Vui lòng kiểm tra lại email.',
  RESET_CODE_EXPIRED: 'Mã xác nhận đã hết hạn hoặc không tồn tại. Vui lòng yêu cầu mã mới.',
  RESET_CODE_TOO_MANY_ATTEMPTS: 'Bạn đã nhập sai mã xác nhận quá nhiều lần. Vui lòng yêu cầu mã mới.',
  EMAIL_CODE_INVALID: 'Mã OTP xác nhận không đúng. Vui lòng kiểm tra lại Gmail.',
  EMAIL_CODE_EXPIRED: 'Mã OTP đã hết hạn hoặc chưa được gửi. Vui lòng gửi lại mã mới.',
  EMAIL_CODE_TOO_MANY_ATTEMPTS: 'Bạn đã nhập sai mã OTP quá nhiều lần. Vui lòng gửi lại mã mới.',
  SIGNUP_TOKEN_EXPIRED: 'Liên kết xác nhận tài khoản đã hết hạn hoặc đã được sử dụng. Vui lòng đăng ký lại.',
  EMAIL_DELIVERY_FAILED: 'Không thể gửi email xác nhận lúc này. Vui lòng thử lại sau.',
}

export function errorMessage(error: unknown): string {
  if (error instanceof SessionStorageError) return error.message
  if (error instanceof ApiError) {
    if (messages[error.code]) return messages[error.code]
    if (error.status === 429) return messages.TOO_MANY_REQUESTS
    return 'Không thể hoàn tất thao tác. Vui lòng thử lại.'
  }
  return 'Không thể kết nối máy chủ. Vui lòng thử lại.'
}
