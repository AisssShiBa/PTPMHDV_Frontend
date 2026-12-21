import type {
  P2pCheckoutWireDto,
  P2pQuoteWireDto,
  PaymentRecordDto,
  PaymentStatus,
  PaymentStatusCategory,
} from './types'

export const MAX_RECIPIENT_QUERY_LENGTH = 254
export const MAX_TRANSFER_NOTE_LENGTH = 255
// Matches PostgreSQL @db.Decimal(20, 2) integer precision (18 integer digits),
// supporting values > Number.MAX_SAFE_INTEGER while blocking unreasonable inputs.
export const MAX_TRANSFER_AMOUNT_DIGITS = 18

export const ALL_PAYMENT_STATUSES: readonly PaymentStatus[] = [
  'PENDING',
  'PROCESSING',
  'SUCCESS',
  'FAILED',
  'REFUNDED',
  'REFUNDING',
  'REFUND_FAILED',
  'CANCELLED',
  'EXPIRED',
] as const

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PHONE_QUERY_REGEX = /^\+?\d[\d ().-]{1,28}\d$/
const ISO_TIMESTAMP_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/
const WIRE_VND_STRING_REGEX = /^\d+(\.0+)?$/

export class PaymentContractError extends Error {
  readonly code: string
  readonly field?: string

  constructor(code: string, message: string, field?: string) {
    super(message)
    this.name = 'PaymentContractError'
    this.code = code
    this.field = field
  }
}

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim())
}

export function isValidIsoDateString(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!ISO_TIMESTAMP_REGEX.test(trimmed)) return false
  return !isNaN(Date.parse(trimmed))
}

export function isValidWireVndString(value: unknown): value is string {
  return typeof value === 'string' && WIRE_VND_STRING_REGEX.test(value)
}

/**
 * Classifies any wire PaymentStatus string (Contract C12):
 * - Known 9 values map strictly to 'success' | 'processing' | 'closed' (never merging REFUNDING/REFUND_FAILED).
 * - Unknown future server statuses map safely to 'unknown' without throwing schema errors.
 */
export function classifyPaymentStatus(status: string): PaymentStatusCategory {
  switch (status) {
    case 'SUCCESS':
      return 'success'
    case 'PENDING':
    case 'PROCESSING':
    case 'REFUNDING':
      return 'processing'
    case 'FAILED':
    case 'CANCELLED':
    case 'EXPIRED':
    case 'REFUNDED':
    case 'REFUND_FAILED':
      return 'closed'
    default:
      return 'unknown'
  }
}

export function isTerminalPaymentStatus(status: string): boolean {
  const category = classifyPaymentStatus(status)
  return category === 'success' || category === 'closed'
}

/**
 * Strips optional .00 wire suffix and leading zeros without floating-point coercion.
 */
export function stripWireVndSuffix(value: string): string {
  if (!WIRE_VND_STRING_REGEX.test(value)) {
    throw new PaymentContractError(
      'INVALID_MONEY_STRING',
      'Giá trị tiền tệ không đúng định dạng chuỗi số nguyên VND.'
    )
  }
  return value.split('.')[0].replace(/^0+(?=\d)/, '')
}

export type ValidationResult =
  | { valid: true; normalized: string; errorMessage?: never }
  | { valid: false; normalized?: never; errorMessage: string }

/**
 * Validates recipient lookup query q locally before hitting /users/lookup (Contract C06).
 * Preserves exact trimmed phone spelling or email without wasting rate-limit slots on partial input.
 */
export function validateRecipientQuery(raw: string): ValidationResult {
  const trimmed = typeof raw === 'string' ? raw.trim() : ''
  if (!trimmed) {
    return {
      valid: false,
      errorMessage: 'Vui lòng nhập email hoặc số điện thoại người nhận.',
    }
  }
  if (trimmed.length > MAX_RECIPIENT_QUERY_LENGTH) {
    return {
      valid: false,
      errorMessage: 'Thông tin tra cứu tối đa 254 ký tự.',
    }
  }

  if (trimmed.includes('@')) {
    if (!EMAIL_REGEX.test(trimmed)) {
      return {
        valid: false,
        errorMessage: 'Vui lòng nhập địa chỉ email đầy đủ và hợp lệ.',
      }
    }
    return { valid: true, normalized: trimmed }
  }

  const digitCount = trimmed.replace(/\D/g, '').length
  if (
    trimmed.length < 3 ||
    trimmed.length > 30 ||
    digitCount < 8 ||
    digitCount > 15 ||
    !PHONE_QUERY_REGEX.test(trimmed)
  ) {
    return {
      valid: false,
      errorMessage: 'Vui lòng nhập email đầy đủ hoặc số điện thoại hợp lệ.',
    }
  }

  return { valid: true, normalized: trimmed }
}

/**
 * Validates P2P transfer amount string (Contract C07):
 * - Accepts positive integer digits (and thousand-grouped dots from AmountField or .00 suffix).
 * - Rejects empty, "0", negative values, letters, non-zero fractional cents, or > 18 digits.
 * - Performs early BigInt comparison when source availableBalance is provided.
 */
export function validateTransferAmountInput(
  raw: string,
  availableBalance?: string | null,
  maxDigits: number = MAX_TRANSFER_AMOUNT_DIGITS
): ValidationResult {
  const trimmed = typeof raw === 'string' ? raw.trim() : ''
  if (!trimmed) {
    return {
      valid: false,
      errorMessage: 'Vui lòng nhập số tiền cần chuyển.',
    }
  }

  if (trimmed.startsWith('-')) {
    return {
      valid: false,
      errorMessage: 'Số tiền chuyển phải là số nguyên dương VND.',
    }
  }

  let digits: string
  if (/^[1-9]\d{0,2}(?:\.\d{3})+$/.test(trimmed)) {
    digits = trimmed.replace(/\./g, '')
  } else if (/^\d+\.00$/.test(trimmed)) {
    digits = trimmed.split('.')[0]
  } else if (/^\d+$/.test(trimmed)) {
    digits = trimmed
  } else {
    return {
      valid: false,
      errorMessage: 'Số tiền chuyển phải là số nguyên dương VND, không có phần lẻ thập phân.',
    }
  }

  const normalized = digits.replace(/^0+(?=\d)/, '')
  if (!/^[1-9]\d*$/.test(normalized)) {
    return {
      valid: false,
      errorMessage: 'Số tiền chuyển phải lớn hơn 0 ₫.',
    }
  }

  if (normalized.length > maxDigits) {
    return {
      valid: false,
      errorMessage: `Số tiền chuyển vượt giới hạn cho phép (tối đa ${maxDigits} chữ số).`,
    }
  }

  const amountBig = BigInt(normalized)
  if (amountBig <= 0n) {
    return {
      valid: false,
      errorMessage: 'Số tiền chuyển phải lớn hơn 0 ₫.',
    }
  }

  if (typeof availableBalance === 'string' && WIRE_VND_STRING_REGEX.test(availableBalance.trim())) {
    const availableNormalized = stripWireVndSuffix(availableBalance.trim())
    const availableBig = BigInt(availableNormalized)
    if (amountBig > availableBig) {
      return {
        valid: false,
        errorMessage: 'Số dư khả dụng trong ví không đủ.',
      }
    }
  }

  return { valid: true, normalized }
}

/**
 * Validates optional transfer note (<= 255 characters after trim).
 */
export function validateTransferNote(raw: string): ValidationResult {
  const normalized = typeof raw === 'string' ? raw.trim() : ''
  if (normalized.length > MAX_TRANSFER_NOTE_LENGTH) {
    return {
      valid: false,
      errorMessage: 'Lời nhắn tối đa 255 ký tự.',
    }
  }
  return { valid: true, normalized }
}

/**
 * Validates unwrapped response from GET /api/users/lookup (Contract C06).
 */
export function parseRecipientLookupDto(raw: unknown): {
  authUserId: string
  maskedName: string
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new PaymentContractError(
      'INVALID_LOOKUP_RESPONSE',
      'Phản hồi tra cứu người nhận không đúng định dạng.'
    )
  }

  const record = raw as Record<string, unknown>

  if (!isValidUuid(record.authUserId)) {
    throw new PaymentContractError(
      'INVALID_RECIPIENT_ID',
      'Mã định danh người nhận không hợp lệ.',
      'authUserId'
    )
  }

  if (typeof record.maskedName !== 'string') {
    throw new PaymentContractError(
      'INVALID_MASKED_NAME',
      'Tên hiển thị người nhận không hợp lệ.',
      'maskedName'
    )
  }
  const maskedName = record.maskedName.trim()
  if (maskedName.length === 0 || maskedName.length > 200) {
    throw new PaymentContractError(
      'INVALID_MASKED_NAME',
      'Tên hiển thị người nhận không hợp lệ.',
      'maskedName'
    )
  }

  const fullName =
    typeof record.fullName === 'string' && record.fullName.trim().length > 0 && record.fullName.trim().length <= 200
      ? record.fullName.trim()
      : null

  return {
    authUserId: record.authUserId.trim(),
    maskedName: fullName ?? maskedName,
  }
}

/**
 * Normalizes wire fee:
 * - Sole exception per spec: safe non-negative integer number -> `${value}`
 * - Or valid non-negative wire VND string (/^\d+(\.0+)?$/) -> integer string
 * - Rejects negative, fractional, or unsafe numeric values.
 */
function parseWireFee(value: unknown): string {
  if (typeof value === 'number') {
    if (Number.isSafeInteger(value) && value >= 0) {
      return `${value}`
    }
    throw new PaymentContractError(
      'INVALID_QUOTE_FEE',
      'Phí giao dịch từ máy chủ không hợp lệ.',
      'fee'
    )
  }

  if (isValidWireVndString(value)) {
    return stripWireVndSuffix(value)
  }

  throw new PaymentContractError(
    'INVALID_QUOTE_FEE',
    'Phí giao dịch từ máy chủ không đúng định dạng.',
    'fee'
  )
}

/**
 * Validates unwrapped response from POST /api/payments/p2p/quote (Contract C07).
 */
export function parseP2pQuoteDto(raw: unknown): P2pQuoteWireDto {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new PaymentContractError(
      'INVALID_QUOTE_RESPONSE',
      'Phản hồi báo giá giao dịch không đúng định dạng.'
    )
  }

  const record = raw as Record<string, unknown>

  if (!isValidUuid(record.destinationUserId)) {
    throw new PaymentContractError(
      'INVALID_DESTINATION_USER_ID',
      'Mã người nhận trong báo giá không hợp lệ.',
      'destinationUserId'
    )
  }

  if (!isValidWireVndString(record.amount)) {
    throw new PaymentContractError(
      'INVALID_QUOTE_AMOUNT',
      'Số tiền trong báo giá không đúng định dạng chuỗi VND.',
      'amount'
    )
  }
  const amount = stripWireVndSuffix(record.amount)
  if (BigInt(amount) <= 0n) {
    throw new PaymentContractError(
      'INVALID_QUOTE_AMOUNT',
      'Số tiền trong báo giá phải lớn hơn 0 ₫.',
      'amount'
    )
  }

  const fee = parseWireFee(record.fee)

  if (!isValidIsoDateString(record.expiresAt)) {
    throw new PaymentContractError(
      'INVALID_QUOTE_EXPIRES_AT',
      'Thời hạn báo giá không đúng chuẩn ISO.',
      'expiresAt'
    )
  }

  return {
    destinationUserId: record.destinationUserId.trim(),
    amount,
    fee,
    expiresAt: record.expiresAt.trim(),
  }
}

/**
 * Validates unwrapped response from POST /api/payments/p2p/checkout (Contract C05, C07, C12).
 * Does NOT reject unrecognized future status values (classified via classifyPaymentStatus).
 */
export function parseP2pCheckoutDto(raw: unknown): P2pCheckoutWireDto {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new PaymentContractError(
      'INVALID_CHECKOUT_RESPONSE',
      'Phản hồi khởi tạo giao dịch không đúng định dạng.'
    )
  }

  const record = raw as Record<string, unknown>

  const rawId = typeof record.id === 'string' ? record.id : record.paymentId
  if (!isValidUuid(rawId)) {
    throw new PaymentContractError(
      'INVALID_PAYMENT_ID',
      'Mã giao dịch khởi tạo không hợp lệ.',
      'id'
    )
  }

  if (typeof record.status !== 'string' || record.status.trim().length === 0) {
    throw new PaymentContractError(
      'INVALID_PAYMENT_STATUS',
      'Trạng thái giao dịch khởi tạo không hợp lệ.',
      'status'
    )
  }

  let holdExpiresAt: string | null = null
  if (record.holdExpiresAt !== undefined && record.holdExpiresAt !== null) {
    if (!isValidIsoDateString(record.holdExpiresAt)) {
      throw new PaymentContractError(
        'INVALID_HOLD_EXPIRES_AT',
        'Thời hạn giữ tiền không đúng chuẩn ISO.',
        'holdExpiresAt'
      )
    }
    holdExpiresAt = record.holdExpiresAt.trim()
  }

  let amount: string | undefined
  if (record.amount !== undefined && record.amount !== null) {
    if (!isValidWireVndString(record.amount)) {
      throw new PaymentContractError(
        'INVALID_CHECKOUT_AMOUNT',
        'Số tiền giao dịch khởi tạo không đúng định dạng chuỗi VND.',
        'amount'
      )
    }
    const normalizedAmount = stripWireVndSuffix(record.amount)
    if (BigInt(normalizedAmount) <= 0n) {
      throw new PaymentContractError(
        'INVALID_CHECKOUT_AMOUNT',
        'Số tiền giao dịch khởi tạo phải lớn hơn 0 ₫.',
        'amount'
      )
    }
    amount = normalizedAmount
  }

  let userId: string | undefined
  if (record.userId !== undefined && record.userId !== null) {
    if (typeof record.userId !== 'string' || record.userId.trim().length === 0) {
      throw new PaymentContractError(
        'INVALID_CHECKOUT_USER_ID',
        'Định danh người gửi không hợp lệ.',
        'userId'
      )
    }
    userId = record.userId.trim()
  }

  let destinationUserId: string | null | undefined
  if (record.destinationUserId !== undefined) {
    if (record.destinationUserId === null) {
      destinationUserId = null
    } else if (typeof record.destinationUserId === 'string' && record.destinationUserId.trim()) {
      destinationUserId = record.destinationUserId.trim()
    } else {
      throw new PaymentContractError(
        'INVALID_CHECKOUT_DESTINATION',
        'Định danh người nhận trong giao dịch không hợp lệ.',
        'destinationUserId'
      )
    }
  }

  return {
    id: rawId.trim(),
    status: record.status.trim(),
    holdExpiresAt,
    replayed: typeof record.replayed === 'boolean' ? record.replayed : false,
    amount,
    userId,
    destinationUserId,
  }
}

/**
 * Validates unwrapped response from GET /api/payments/:id (Contract C07 & C12).
 * Normalizes amount to canonical positive integer VND string without .00.
 */
export function parsePaymentRecordDto(raw: unknown): PaymentRecordDto {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new PaymentContractError(
      'INVALID_PAYMENT_RECORD',
      'Bản ghi giao dịch từ máy chủ không đúng định dạng.'
    )
  }

  const record = raw as Record<string, unknown>

  if (!isValidUuid(record.id)) {
    throw new PaymentContractError(
      'INVALID_PAYMENT_RECORD_ID',
      'Mã giao dịch không hợp lệ.',
      'id'
    )
  }

  if (typeof record.userId !== 'string' || record.userId.trim().length === 0) {
    throw new PaymentContractError(
      'INVALID_PAYMENT_USER_ID',
      'Mã người dùng của giao dịch không hợp lệ.',
      'userId'
    )
  }

  if (typeof record.status !== 'string' || record.status.trim().length === 0) {
    throw new PaymentContractError(
      'INVALID_PAYMENT_STATUS',
      'Trạng thái giao dịch không hợp lệ.',
      'status'
    )
  }

  if (!isValidWireVndString(record.amount)) {
    throw new PaymentContractError(
      'INVALID_PAYMENT_AMOUNT',
      'Số tiền giao dịch không đúng định dạng chuỗi VND.',
      'amount'
    )
  }
  const amount = stripWireVndSuffix(record.amount)
  if (BigInt(amount) <= 0n) {
    throw new PaymentContractError(
      'INVALID_PAYMENT_AMOUNT',
      'Số tiền giao dịch phải lớn hơn 0 ₫.',
      'amount'
    )
  }

  let destinationUserId: string | null = null
  if (record.destinationUserId !== undefined && record.destinationUserId !== null) {
    if (typeof record.destinationUserId !== 'string') {
      throw new PaymentContractError(
        'INVALID_PAYMENT_DESTINATION',
        'Người nhận của giao dịch không hợp lệ.',
        'destinationUserId'
      )
    }
    destinationUserId = record.destinationUserId.trim() || null
  }

  let holdExpiresAt: string | null = null
  if (record.holdExpiresAt !== undefined && record.holdExpiresAt !== null) {
    if (!isValidIsoDateString(record.holdExpiresAt)) {
      throw new PaymentContractError(
        'INVALID_HOLD_EXPIRES_AT',
        'Thời hạn giữ tiền không đúng chuẩn ISO.',
        'holdExpiresAt'
      )
    }
    holdExpiresAt = record.holdExpiresAt.trim()
  }

  if (!isValidIsoDateString(record.createdAt)) {
    throw new PaymentContractError(
      'INVALID_PAYMENT_CREATED_AT',
      'Thời gian tạo giao dịch không đúng chuẩn ISO.',
      'createdAt'
    )
  }

  const updatedAtRaw =
    record.updatedAt !== undefined && record.updatedAt !== null
      ? record.updatedAt
      : record.createdAt
  if (!isValidIsoDateString(updatedAtRaw)) {
    throw new PaymentContractError(
      'INVALID_PAYMENT_UPDATED_AT',
      'Thời gian cập nhật giao dịch không đúng chuẩn ISO.',
      'updatedAt'
    )
  }

  return {
    id: record.id.trim(),
    userId: record.userId.trim(),
    status: record.status.trim(),
    amount,
    destinationUserId,
    workflow: typeof record.workflow === 'string' ? record.workflow.trim() : undefined,
    failureCode: typeof record.failureCode === 'string' ? record.failureCode.trim() : null,
    failureReason: typeof record.failureReason === 'string' ? record.failureReason.trim() : null,
    holdExpiresAt,
    createdAt: record.createdAt.trim(),
    updatedAt: updatedAtRaw.trim(),
  }
}
