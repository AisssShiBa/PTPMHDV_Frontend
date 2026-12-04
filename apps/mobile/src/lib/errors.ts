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
