import axios, { type AxiosError } from 'axios'

export interface ApiErrorObject {
  code: string
  message: string
  traceId?: string
  details?: unknown
}

export interface ApiResponse<T> {
  success: boolean
  data?: T
  error?: ApiErrorObject | null
  message?: string | null
  requestId?: string
}

type ApiErrorResponse = ApiResponse<unknown> & {
  code?: string
  details?: unknown
}

export function isApiAxiosError(error: unknown): error is AxiosError<ApiErrorResponse> {
  return axios.isAxiosError<ApiErrorResponse>(error)
}

export function errorDetails<T = unknown>(error: unknown): T | undefined {
  if (isApiAxiosError(error)) {
    return (error.response?.data as ApiResponse<unknown> | undefined)?.error?.details as T | undefined
  }
  return undefined
}

export function unwrap<T>(body: ApiResponse<T>): T {
  if (!body.success || body.data === undefined) {
    const errorMsg = body.error?.message || body.message || 'Phản hồi không hợp lệ. Vui lòng thử lại.'
    throw new Error(errorMsg)
  }
  return body.data
}

export function errorCode(error: unknown): string | undefined {
  if (error instanceof Error && ['FundingError', 'MerchantError'].includes(error.name) && 'code' in error && typeof error.code === 'string') return error.code
  return isApiAxiosError(error) ? error.response?.data?.error?.code : undefined
}

const errorMessages: Record<string, string> = {
    TOPUP_OUTCOME_UNKNOWN: 'Chưa xác định được kết quả lệnh nạp. Vui lòng kiểm tra trạng thái trước khi gửi lại.',
    TOPUP_PROCESSING: 'Lệnh nạp đang được xử lý. Vui lòng kiểm tra trạng thái, không gửi lại yêu cầu.',
    SERVICE_UNAVAILABLE: 'Dịch vụ tạm thời không khả dụng. Vui lòng thử lại sau.',
    KYC_OUTCOME_UNKNOWN: 'Chưa xác định được kết quả cập nhật hồ sơ. Vui lòng kiểm tra trạng thái trước khi gửi lại.',
    MERCHANT_NOT_APPROVED: 'Đối tác chưa được duyệt. Vui lòng tải lại trạng thái.',
    MERCHANT_INVALID_RESPONSE: 'Phản hồi đối tác chưa hợp lệ. Vui lòng kiểm tra trạng thái trước khi gửi lại.',
    MERCHANT_INVALID_INPUT: 'Thông tin đăng ký chưa hợp lệ. Vui lòng kiểm tra lại.',
    INVALID_PIN: 'Mã PIN không đúng. Vui lòng nhập lại.',
    PIN_INVALID: 'Mã PIN không đúng. Vui lòng nhập lại.',
    TRANSACTION_TOKEN_EXPIRED: 'Xác thực đã hết hạn. Chỉ nhập PIN mới khi máy chủ xác nhận lệnh vẫn chờ xác nhận.',
    TXN_TOKEN_MISMATCH: 'Xác thực không khớp giao dịch. Vui lòng kiểm tra trạng thái.',
    TXN_TOKEN_REUSED: 'Xác thực đã được sử dụng. Vui lòng kiểm tra trạng thái, không gửi lại.',
    INVALID_TRANSACTION_TOKEN: 'Xác thực giao dịch không hợp lệ. Vui lòng kiểm tra trạng thái.',
    BANK_DECLINED: 'Ngân hàng mô phỏng đã từ chối lệnh rút. Kiểm tra số dư hiện tại từ máy chủ.',
    CASHOUT_FAILED: 'Lệnh rút không thành công. Vui lòng kiểm tra trạng thái và số dư từ máy chủ.',
    CASHOUT_NOT_CONFIRMABLE: 'Lệnh không còn ở bước xác nhận. Vui lòng kiểm tra trạng thái.',
    INSUFFICIENT_BALANCE: 'Số dư khả dụng không đủ để thực hiện lệnh rút.',
    HTTP_400: 'Thông tin giao dịch chưa hợp lệ. Vui lòng kiểm tra lại.',
    HTTP_401: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    HTTP_403: 'Bạn không có quyền thực hiện giao dịch này.',
    HTTP_409: 'Trạng thái giao dịch đã thay đổi. Vui lòng kiểm tra lại.',
    HTTP_422: 'Nội dung yêu cầu không phù hợp. Vui lòng kiểm tra giao dịch trước.',
    HTTP_423: 'Giao dịch đang bị khóa. Vui lòng thử lại sau.',
    HTTP_429: 'Bạn thao tác quá nhanh. Vui lòng đợi một lát.',
    HTTP_503: 'Máy chủ đang xử lý hoặc tạm gián đoạn. Vui lòng kiểm tra trạng thái.',
    FUNDING_TIMEOUT: 'Hết thời gian chờ. Chưa xác định kết quả; vui lòng kiểm tra trạng thái.',
    FUNDING_NETWORK: 'Mất kết nối máy chủ. Chưa xác định kết quả; vui lòng kiểm tra trạng thái.',
    FUNDING_REDIRECT_UNTRUSTED: 'Chưa thể chuyển tới cổng thanh toán. Vui lòng kiểm tra lệnh đã tạo trong lịch sử.',
    FUNDING_CONTRACT_UNCONFIRMED: 'Chức năng nạp tiền đang chờ đồng bộ kết nối máy chủ. Chưa tạo giao dịch.',
    FUNDING_INTENT_CHANGED: 'Yêu cầu trước cần được kiểm tra trạng thái trước khi đổi số tiền.',
    FUNDING_BUSY: 'Yêu cầu đang được xử lý. Vui lòng đợi.',
    FUNDING_RECONCILE_REQUIRED: 'Vui lòng kiểm tra trạng thái lệnh rút trước khi xác nhận lại.',
    IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD: 'Yêu cầu đã dùng cho nội dung khác. Vui lòng kiểm tra giao dịch trước.',
    CASHOUT_PROCESSING: 'Lệnh rút đang được xử lý. Vui lòng kiểm tra trạng thái.',
    CASHOUT_PAYOUT_PENDING: 'Lệnh rút đang chờ kết quả chi trả.',
    DUPLICATE_RESOURCE: 'Thông tin đã tồn tại. Vui lòng kiểm tra lại.',
    KYC_DOCUMENT_REQUIRED: 'Vui lòng chọn ảnh giấy tờ JPEG hoặc PNG.',
    INVALID_IMAGE: 'Ảnh không hợp lệ. Vui lòng chọn ảnh JPEG hoặc PNG khác.',
    INVALID_UPLOAD: 'Tệp tải lên không hợp lệ. Vui lòng chọn lại ảnh.',
    FILE_TOO_LARGE: 'Ảnh phải có dung lượng tối đa 5MB.',
    INVALID_TRANSITION: 'Trạng thái đã thay đổi. Vui lòng tải lại thông tin.',
    CONCURRENT_UPDATE: 'Hồ sơ vừa được cập nhật. Vui lòng tải lại trước khi gửi.',
    INVALID_CREDENTIALS: 'Tên đăng nhập hoặc mật khẩu không đúng.',
    PIN_LOCKED: 'Mã PIN đã bị tạm khóa do nhập sai nhiều lần. Vui lòng thử lại sau.',
    PIN_NOT_SETUP: 'Bạn chưa thiết lập mã PIN giao dịch. Vui lòng cài đặt mã PIN trước.',
    LIMIT_EXCEEDED: 'Giao dịch vượt quá hạn mức cho phép. Vui lòng nâng cấp gói KYC.',
    RATE_LIMIT_EXCEEDED: 'Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại.',
    INSUFFICIENT_FUNDS: 'Số dư khả dụng trong ví không đủ để thực hiện giao dịch.',
    IDEMPOTENCY_KEY_REUSED: 'Yêu cầu giao dịch đang được xử lý hoặc đã hoàn tất.',
    TOKEN_EXPIRED: 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.',
    TOKEN_REUSE_DETECTED: 'Phát hiện phiên làm việc bất thường. Vui lòng đăng nhập lại.',
    UNAUTHORIZED: 'Bạn chưa đăng nhập hoặc phiên đã hết hạn.',
    FORBIDDEN: 'Bạn không có quyền thực hiện chức năng này.',
    QR_EXPIRED: 'Mã QR đăng nhập đã hết hạn hoặc không tồn tại. Vui lòng tạo mã mới.',
    TXN_TOKEN_EXPIRED: 'Mã xác thực giao dịch đã hết hạn (chỉ có hiệu lực trong 60 giây). Vui lòng thử lại.',
    TXN_TOKEN_INVALID: 'Mã xác thực giao dịch không hợp lệ.',
    VOUCHER_NOT_FOUND: 'Không tìm thấy mã voucher hoặc bạn chưa lưu mã này.',
    VOUCHER_EXPIRED: 'Mã voucher đã hết hạn hoặc chưa đến thời gian sử dụng.',
    VOUCHER_OUT_OF_QUOTA: 'Mã voucher đã hết lượt sử dụng.',
    VOUCHER_ALREADY_CLAIMED: 'Bạn đã lưu đủ giới hạn cho mã voucher này.',
    VOUCHER_MIN_ORDER_NOT_MET: 'Đơn hàng chưa đạt giá trị tối thiểu để áp dụng voucher.',
    VOUCHER_NOT_APPLICABLE: 'Mã voucher không áp dụng cho loại giao dịch này hoặc đang tạm dừng.',
    VOUCHER_IN_USE: 'Mã voucher đang được giữ bởi một giao dịch khác hoặc đã sử dụng.',
    VOUCHER_CODE_ALREADY_EXISTS: 'Mã voucher này đã tồn tại. Vui lòng chọn mã khác.',
    RESET_CODE_INVALID: 'Mã xác nhận không đúng. Vui lòng kiểm tra lại email.',
    RESET_CODE_EXPIRED: 'Mã xác nhận đã hết hạn hoặc không tồn tại. Vui lòng yêu cầu mã mới.',
    RESET_CODE_TOO_MANY_ATTEMPTS: 'Bạn đã nhập sai mã xác nhận quá nhiều lần. Vui lòng yêu cầu mã mới.',
    EMAIL_CODE_INVALID: 'Mã xác thực email không đúng. Vui lòng kiểm tra lại hộp thư.',
    EMAIL_CODE_EXPIRED: 'Mã xác thực email đã hết hạn hoặc chưa được gửi. Vui lòng bấm Gửi mã.',
    EMAIL_CODE_TOO_MANY_ATTEMPTS: 'Bạn đã nhập sai mã xác thực quá nhiều lần. Vui lòng gửi lại mã mới.',
    SIGNUP_TOKEN_EXPIRED: 'Liên kết xác nhận tài khoản đã hết hạn hoặc đã được sử dụng. Vui lòng đăng ký lại.',
    BANK_ACCOUNT_REQUIRED: 'Vui lòng cập nhật số tài khoản ngân hàng liên kết trước khi rút về ngân hàng.',
    NOTHING_TO_SETTLE: 'Ví Merchant hiện chưa có số dư khả dụng để đối soát.',
    EMAIL_DELIVERY_FAILED: 'Không thể gửi email xác nhận lúc này. Vui lòng thử lại sau.'
}

function localizedErrorMessage(error: unknown): string {
  const code = errorCode(error)
  if (error instanceof Error && ['FundingError', 'MerchantError'].includes(error.name)) {
    const message = code && errorMessages[code] ? errorMessages[code] : 'Chưa thể hoàn tất yêu cầu. Vui lòng kiểm tra trạng thái.'
    const id = 'requestId' in error && typeof error.requestId === 'string' ? error.requestId : undefined
    return id && /^[a-zA-Z0-9_.:-]{1,128}$/.test(id) ? `${message} Mã yêu cầu: ${id}` : message
  }
  if (code) {
    if (Object.hasOwn(errorMessages, code)) return errorMessages[code]
    if (code.startsWith('TXN_TOKEN_')) return 'Mã xác thực giao dịch không hợp lệ hoặc đã hết hạn.'
  }

  if (isApiAxiosError(error)) {
    if (!error.response) return 'Không thể kết nối máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.'
    switch (error.response.status) {
      case 400: return 'Thông tin chưa hợp lệ. Vui lòng kiểm tra các trường và thử lại.'
      case 401: return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
      case 403: return 'Bạn không có quyền thực hiện thao tác này.'
      case 404: return 'Không tìm thấy dữ liệu yêu cầu.'
      case 409: return 'Dữ liệu đã thay đổi hoặc đang bị xung đột. Vui lòng thử lại.'
      case 410: return 'Dữ liệu yêu cầu đã hết hạn.'
      case 413: return 'Tệp quá lớn. Vui lòng chọn ảnh tối đa 5MB.'
      case 422: return 'Dữ liệu không đáp ứng quy tắc xử lý của hệ thống.'
      case 423: return 'Tài khoản hoặc tính năng đang bị tạm khóa. Vui lòng thử lại sau.'
      case 429: return 'Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại.'
      case 500: return 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau.'
      case 502:
      case 503:
      case 504: return 'Máy chủ đang xử lý hoặc tạm gián đoạn. Vui lòng kiểm tra trạng thái.'
    }
    return 'Không thể hoàn tất thao tác. Vui lòng thử lại.'
  }

  if (error instanceof Error && error.message) {
    return error.message
  }

  return 'Không thể hoàn tất thao tác. Vui lòng thử lại.'
}

export function errorMessage(error: unknown): string {
  const message = localizedErrorMessage(error)
  const requestId = error instanceof Error && error.name === 'FundingError' && 'requestId' in error
    ? error.requestId
    : axios.isAxiosError<ApiResponse<unknown>>(error)
      ? error.response?.data?.requestId ?? error.response?.headers?.['x-request-id'] ?? error.response?.data?.error?.traceId
      : undefined

  // Include only a bounded correlation ID, never the backend's raw error message.
  return typeof requestId === 'string' && /^[a-zA-Z0-9_.:-]{1,128}$/.test(requestId)
    ? `${message} Mã yêu cầu: ${requestId}`
    : message
}
