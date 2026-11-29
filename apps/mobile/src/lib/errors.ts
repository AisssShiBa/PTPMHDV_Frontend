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
