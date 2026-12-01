import { ApiError, type ApiErrorDetails } from '@finvault/api-client'
import { errorMessage as formatApiError } from '../../lib/errors'
import { formatVnd } from '../../lib/money'
import {
  isValidWireVndString,
  parseP2pCheckoutDto,
  parseP2pQuoteDto,
  parsePaymentRecordDto,
  parseRecipientLookupDto,
  PaymentContractError,
  stripWireVndSuffix,
  validateRecipientQuery,
  validateTransferAmountInput,
  validateTransferNote,
} from './payment.schema'
import type {
  CheckoutIntentSnapshot,
  ConfirmPaymentViewModel,
  P2pCheckoutData,
  P2pCheckoutWireDto,
  P2pQuoteData,
  P2pQuoteHandoff,
  P2pQuoteWireDto,
  PaymentFlowSnapshot,
  PaymentPinRequest,
  PaymentReceiptViewModel,
  PaymentRecordDto,
  QuoteReviewViewModel,
  ReceiptTone,
  TransferEntryViewModel,
} from './types'

export const QUOTE_FALLBACK_TTL_MS = 60_000
export const QUOTE_MAX_REASONABLE_TTL_MS = 5 * 60 * 1000
export const HOLD_FALLBACK_TTL_MS = 5 * 60 * 1000
export const HOLD_MAX_REASONABLE_TTL_MS = 15 * 60 * 1000
export const DEFAULT_LOOKUP_COOLDOWN_MS = 60_000
export const CONFIRM_POLL_BUDGET_MS = 20_000
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000

/**
 * Generates a cryptographically secure UUID v4 strictly from CSPRNG sources:
 * 1. Uses Expo SDK 58 native JSI globalThis.expo.uuidv4() on iOS/Android Hermes.
 * 2. Uses globalThis.crypto.randomUUID() on Node.js / Web.
 * 3. Throws PaymentContractError if neither CSPRNG source is available.
 */
export function generateSecureIdempotencyKey(): string {
  const expoRuntime = (globalThis as { expo?: { uuidv4?: () => string } }).expo
  if (expoRuntime && typeof expoRuntime.uuidv4 === 'function') {
    return expoRuntime.uuidv4()
  }
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }
  throw new PaymentContractError(
    'MISSING_CSPRNG_UUID',
    'Thiết bị không hỗ trợ bộ sinh mã định danh giao dịch an toàn.'
  )
}

/**
 * Formats an ISO UTC timestamp into fixed Vietnam time (+07:00) using UTC getters only.
 */
export function formatPaymentVietnamTime(isoString: string | null | undefined): string {
  if (!isoString) return 'Đang cập nhật'
  const utcMs = Date.parse(isoString)
  if (isNaN(utcMs)) return 'Đang cập nhật'

  const shifted = new Date(utcMs + VIETNAM_OFFSET_MS)
  const pad2 = (n: number): string => String(n).padStart(2, '0')
  const day = pad2(shifted.getUTCDate())
  const month = pad2(shifted.getUTCMonth() + 1)
  const year = String(shifted.getUTCFullYear())
  const hours = pad2(shifted.getUTCHours())
  const minutes = pad2(shifted.getUTCMinutes())
  return `${hours}:${minutes} · ${day}/${month}/${year}`
}

/**
 * Strips .00 safely to produce a canonical integer VND string for BigInt math and formatVnd.
 */
export function normalizeVndIntegerString(value: string): string {
  return stripWireVndSuffix(value.trim())
}

/**
 * Parses Retry-After header or error details (seconds or HTTP-date) with a 60s default fallback.
 */
export function parseRetryAfterMs(
  headerOrDetails: unknown,
  now: number,
  fallbackMs: number = DEFAULT_LOOKUP_COOLDOWN_MS
): number {
  let candidate: unknown = headerOrDetails
  if (candidate && typeof candidate === 'object') {
    const bag = candidate as Record<string, unknown>
    candidate = bag.retryAfter ?? bag['retry-after'] ?? bag['Retry-After']
  }

  if (typeof candidate === 'number') {
    if (Number.isSafeInteger(candidate) && candidate > 0) {
      return candidate * 1000
    }
    return fallbackMs
  }

  if (typeof candidate === 'string') {
    const trimmed = candidate.trim()
    if (!trimmed) return fallbackMs

    if (/^\d{1,7}$/.test(trimmed)) {
      const secs = +trimmed
      return secs > 0 ? secs * 1000 : fallbackMs
    }

    const parsedDateMs = Date.parse(trimmed)
    if (!isNaN(parsedDateMs) && parsedDateMs > now) {
      return parsedDateMs - now
    }
  }

  return fallbackMs
}

function formatLimitExceededDetails(details?: ApiErrorDetails): string | null {
  if (!details || typeof details !== 'object') return null
  const { limitType, limit, remaining } = details
  if (!limitType) return null

  const hasValidLimit = typeof limit === 'string' && isValidWireVndString(limit.trim())
  const hasValidRemaining =
    typeof remaining === 'string' && isValidWireVndString(remaining.trim())

  const limitLabel = hasValidLimit ? formatVnd(normalizeVndIntegerString(limit)) : null
  const remainingLabel = hasValidRemaining
    ? formatVnd(normalizeVndIntegerString(remaining))
    : null

  if (limitType === 'PER_TXN') {
    if (limitLabel && remainingLabel) {
      return `Vượt hạn mức tối đa mỗi giao dịch (${limitLabel}). Tối đa có thể chuyển ${remainingLabel}.`
    }
    if (limitLabel) {
      return `Vượt hạn mức tối đa mỗi giao dịch (${limitLabel}).`
    }
  }

  if (limitType === 'PER_DAY') {
    if (limitLabel && remainingLabel) {
      return `Vượt hạn mức giao dịch trong ngày (${limitLabel}). Hạn mức còn lại hôm nay là ${remainingLabel}.`
    }
    if (limitLabel) {
      return `Vượt hạn mức giao dịch trong ngày (${limitLabel}).`
    }
  }

  if (limitType === 'PER_MONTH') {
    if (limitLabel && remainingLabel) {
      return `Vượt hạn mức giao dịch trong tháng (${limitLabel}). Hạn mức còn lại tháng này là ${remainingLabel}.`
    }
    if (limitLabel) {
      return `Vượt hạn mức giao dịch trong tháng (${limitLabel}).`
    }
  }

  if (limitLabel) {
    return `Giao dịch vượt quá hạn mức cho phép (${limitLabel}).`
  }

  return 'Giao dịch vượt quá hạn mức cho phép.'
}

function formatPinInvalidDetails(details?: ApiErrorDetails): string {
  if (details && typeof details === 'object') {
    const rawRemaining =
      (details as Record<string, unknown>).remainingAttempts ?? details.attemptsLeft
    if (typeof rawRemaining === 'number' && Number.isSafeInteger(rawRemaining) && rawRemaining >= 0) {
      return `Mã PIN giao dịch không chính xác. Bạn còn ${rawRemaining} lần thử.`
    }
  }
  return 'Mã PIN giao dịch không chính xác.'
}

function formatPinLockedDetails(details?: ApiErrorDetails): string {
  if (details && typeof details === 'object') {
    const rawSecs = (details as Record<string, unknown>).remainingSeconds
    if (typeof rawSecs === 'number' && Number.isSafeInteger(rawSecs) && rawSecs > 0) {
      const minutes = Math.ceil(rawSecs / 60)
      return `Mã PIN đang bị tạm khóa do nhập sai nhiều lần. Vui lòng thử lại sau khoảng ${minutes} phút.`
    }
  }
  return 'Tài khoản bị tạm khóa giao dịch do nhập sai mã PIN nhiều lần.'
}

/**
 * Classifies lookup, quote, checkout, PIN, and confirm errors into clean Vietnamese messages.
 * Always prioritizes error.code BEFORE falling back to HTTP status codes,
 * and never exposes raw English server strings.
 */
export function describePaymentError(error: unknown): string {
  if (error instanceof PaymentContractError) {
    return error.message
  }

  if (error instanceof ApiError) {
    switch (error.code) {
      case 'SELF_TRANSFER_NOT_ALLOWED':
      case 'SAME_WALLET_TRANSFER':
        return 'Không thể chuyển tiền cho chính mình.'
      case 'RECIPIENT_NOT_FOUND':
        return 'Không tìm thấy người nhận hợp lệ (tài khoản chưa đăng ký hoặc là chính bạn).'
      case 'DESTINATION_WALLET_NOT_FOUND':
        return 'Người nhận chưa kích hoạt ví FinVault.'
      case 'DESTINATION_WALLET_NOT_ACTIVE':
        return 'Ví của người nhận hiện không ở trạng thái hoạt động.'
      case 'SENDER_WALLET_NOT_FOUND':
      case 'WALLET_NOT_FOUND':
        return 'Tài khoản chưa có ví hoạt động.'
      case 'WALLET_LOCKED':
        return 'Ví của bạn đang bị khóa. Vui lòng liên hệ hỗ trợ.'
      case 'INVALID_AMOUNT':
        return 'Số tiền chuyển không hợp lệ. Vui lòng nhập số nguyên dương VND.'
      case 'INSUFFICIENT_FUNDS':
        return 'Số dư khả dụng trong ví không đủ.'
      case 'LIMIT_EXCEEDED':
        return formatLimitExceededDetails(error.details) ?? 'Giao dịch vượt quá hạn mức cho phép.'
      case 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD':
        return 'Thông tin yêu cầu đã thay đổi so với phiên khởi tạo trước. Vui lòng thử lại.'
      case 'IDEMPOTENCY_REQUEST_IN_PROGRESS':
        return 'Giao dịch đang được máy chủ xử lý. Vui lòng đợi trong giây lát rồi kiểm tra lại.'
      case 'CHECKOUT_FAILED':
        return 'Yêu cầu khởi tạo trước đó không thành công. Vui lòng thực hiện lại để tạo yêu cầu mới.'
      case 'WALLET_UNAVAILABLE':
        return 'Hệ thống ví đang bận xử lý. Vui lòng bấm thử lại cùng giao dịch.'
      case 'PAYMENT_PROCESSING':
        return 'Giao dịch đang được đối soát kết quả. Vui lòng kiểm tra trạng thái giao dịch.'
      case 'PAYMENT_EXPIRED':
        return 'Thời gian giữ tiền cho giao dịch đã hết hạn. Vui lòng tạo lại báo giá mới.'
      case 'PAYMENT_NOT_CONFIRMABLE':
      case 'PAYMENT_NOT_PENDING':
        return 'Giao dịch không còn ở trạng thái chờ xác nhận. Vui lòng kiểm tra trạng thái.'
      case 'PAYMENT_ALREADY_CONFIRMED':
        return 'Giao dịch đã được gửi xác nhận trước đó. Đang đồng bộ kết quả.'
      case 'TXN_TOKEN_EXPIRED':
      case 'TRANSACTION_TOKEN_EXPIRED':
        return 'Phiên xác thực mã PIN đã hết hạn. Vui lòng nhập lại mã PIN.'
      case 'TXN_TOKEN_REUSED':
        return 'Mã xác thực giao dịch đã được sử dụng. Đang kiểm tra kết quả giao dịch.'
      case 'TXN_TOKEN_MISMATCH':
        return 'Mã xác thực không khớp với giao dịch hiện tại.'
      case 'PIN_NOT_SETUP':
      case 'PIN_NOT_SET':
        return 'Bạn chưa thiết lập mã PIN giao dịch. Vui lòng cài đặt mã PIN trước khi chuyển tiền.'
      case 'INVALID_PIN':
      case 'PIN_INVALID':
        return formatPinInvalidDetails(error.details)
      case 'PIN_LOCKED':
        return formatPinLockedDetails(error.details)
      case 'RATE_LIMIT_EXCEEDED':
      case 'TOO_MANY_REQUESTS':
        return 'Bạn thao tác quá nhanh. Vui lòng đợi một lúc rồi thử lại.'
      case 'SESSION_CHANGED':
        return 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.'
      case 'SESSION_EXPIRED':
      case 'INVALID_REFRESH_TOKEN':
      case 'INVALID_GATEWAY_TOKEN':
      case 'UNAUTHORIZED':
        return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
      case 'TIMEOUT':
        return 'Máy chủ phản hồi quá lâu. Vui lòng thử lại.'
      case 'NETWORK_ERROR':
        return 'Không thể kết nối máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.'
      default:
        break
    }

    if (error.isTimeout) {
      return 'Máy chủ phản hồi quá lâu. Vui lòng thử lại.'
    }
    if (error.isNetwork) {
      return 'Không thể kết nối máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.'
    }

    if (error.status === 429) {
      return 'Bạn thao tác quá nhanh. Vui lòng đợi một lúc rồi thử lại.'
    }
    if (error.status === 423) {
      return formatPinLockedDetails(error.details)
    }
    if (error.status === 422) {
      return (
        formatLimitExceededDetails(error.details) ??
        'Dữ liệu giao dịch không hợp lệ hoặc vượt hạn mức.'
      )
    }
    if (error.status === 410) {
      return 'Thời gian giữ tiền cho giao dịch đã hết hạn.'
    }
    if (error.status === 401) {
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
    }
    if (error.status === 403) {
      return 'Bạn không có quyền thực hiện thao tác này.'
    }
    if (error.status === 404) {
      return 'Không tìm thấy thông tin yêu cầu. Vui lòng kiểm tra lại.'
    }

    return formatApiError(error)
  }

  return formatApiError(error)
}

/**
 * Adapts a validated P2pQuoteWireDto into P2pQuoteData (Contract C07).
 */
export function adaptP2pQuote(
  dto: P2pQuoteWireDto,
  expectedDestinationUserId: string,
  expectedAmount: string,
  receivedAt: number
): P2pQuoteData {
  if (dto.destinationUserId.toLowerCase() !== expectedDestinationUserId.trim().toLowerCase()) {
    throw new PaymentContractError(
      'QUOTE_RECIPIENT_MISMATCH',
      'Người nhận trên báo giá không khớp với yêu cầu hiện tại.',
      'destinationUserId'
    )
  }

  const normalizedExpectedAmount = normalizeVndIntegerString(expectedAmount)
  const dtoAmountBig = BigInt(dto.amount)
  const expectedAmountBig = BigInt(normalizedExpectedAmount)
  if (dtoAmountBig !== expectedAmountBig) {
    throw new PaymentContractError(
      'QUOTE_AMOUNT_MISMATCH',
      'Số tiền trên báo giá không khớp với yêu cầu hiện tại.',
      'amount'
    )
  }

  const feeBig = BigInt(dto.fee)
  const totalDebit = (dtoAmountBig + feeBig).toString()

  const serverExpiresMs = Date.parse(dto.expiresAt)
  const ttlDelta = serverExpiresMs - receivedAt
  const clockSkewAdjusted = ttlDelta <= 0 || ttlDelta > QUOTE_MAX_REASONABLE_TTL_MS
  const deadline = clockSkewAdjusted ? receivedAt + QUOTE_FALLBACK_TTL_MS : serverExpiresMs

  return {
    destinationUserId: dto.destinationUserId,
    amount: dto.amount,
    fee: dto.fee,
    totalDebit,
    expiresAt: dto.expiresAt,
    receivedAt,
    deadline,
    clockSkewAdjusted,
  }
}

/**
 * Verifies post-checkout contract match against CheckoutIntentSnapshot (Contract C07):
 * - Checks userId (if present), destinationUserId (if present), and BigInt amount (if present).
 * - Computes clock-skew-safe holdDeadline (+5m fallback if holdExpiresAt is skewed).
 */
export function adaptP2pCheckout(
  dto: P2pCheckoutWireDto,
  intent: CheckoutIntentSnapshot,
  receivedAt: number
): { ok: true; data: P2pCheckoutData } | { ok: false; errorMessage: string } {
  if (dto.userId && dto.userId.toLowerCase() !== intent.ownerId.toLowerCase()) {
    return {
      ok: false,
      errorMessage:
        'Dữ liệu giao dịch không khớp, vui lòng không thao tác lại; khoản giữ tiền sẽ tự hoàn khi hết hạn.',
    }
  }

  if (
    dto.destinationUserId !== undefined &&
    dto.destinationUserId !== null &&
    dto.destinationUserId.toLowerCase() !== intent.destinationUserId.toLowerCase()
  ) {
    return {
      ok: false,
      errorMessage:
        'Dữ liệu giao dịch không khớp, vui lòng không thao tác lại; khoản giữ tiền sẽ tự hoàn khi hết hạn.',
    }
  }

  if (dto.amount !== undefined && BigInt(dto.amount) !== BigInt(intent.amount)) {
    return {
      ok: false,
      errorMessage:
        'Dữ liệu giao dịch không khớp, vui lòng không thao tác lại; khoản giữ tiền sẽ tự hoàn khi hết hạn.',
    }
  }

  const canonicalAmount = dto.amount ?? intent.amount
  let holdDeadline: number | null = null
  if (dto.holdExpiresAt) {
    const parsedHoldMs = Date.parse(dto.holdExpiresAt)
    const delta = parsedHoldMs - receivedAt
    holdDeadline =
      delta <= 0 || delta > HOLD_MAX_REASONABLE_TTL_MS
        ? receivedAt + HOLD_FALLBACK_TTL_MS
        : parsedHoldMs
  }

  return {
    ok: true,
    data: {
      id: dto.id,
      status: dto.status,
      amount: canonicalAmount,
      holdExpiresAt: dto.holdExpiresAt,
      holdDeadline,
      receivedAt,
      replayed: dto.replayed,
    },
  }
}

export function getQuoteRemainingSeconds(
  quote: P2pQuoteData | null | undefined,
  now: number
): number {
  if (!quote) return 0
  const remainingMs = quote.deadline - now
  if (remainingMs <= 0) return 0
  return Math.ceil(remainingMs / 1000)
}

export function getHoldRemainingSeconds(
  checkout: P2pCheckoutData | null | undefined,
  now: number
): number {
  if (!checkout || checkout.holdDeadline === null) return 0
  const remainingMs = checkout.holdDeadline - now
  if (remainingMs <= 0) return 0
  return Math.ceil(remainingMs / 1000)
}

/**
 * Builds the clean P2pQuoteHandoff object iff quote is valid, matches draft, and now < quote.deadline.
 */
export function buildP2pQuoteHandoff(
  snapshot: PaymentFlowSnapshot,
  now: number
): P2pQuoteHandoff | null {
  const { ownerId, draft, recipient, quote } = snapshot
  if (!ownerId || !recipient || !quote) return null

  if (draft.recipientQuery.trim() !== recipient.matchedQuery) {
    return null
  }

  if (quote.destinationUserId.toLowerCase() !== recipient.authUserId.toLowerCase()) {
    return null
  }

  const amountCheck = validateTransferAmountInput(draft.amount, snapshot.availableBalance)
  if (!amountCheck.valid) return null

  if (BigInt(amountCheck.normalized) !== BigInt(quote.amount)) {
    return null
  }

  const noteCheck = validateTransferNote(draft.note)
  if (!noteCheck.valid) return null

  if (now >= quote.deadline) {
    return null
  }

  return {
    ownerId,
    destinationUserId: recipient.authUserId,
    recipientMaskedName: recipient.maskedName,
    amount: quote.amount,
    fee: quote.fee,
    totalDebit: quote.totalDebit,
    note: noteCheck.normalized,
    expiresAt: quote.expiresAt,
  }
}

export function isFlowLockedByPendingExecution(snapshot: PaymentFlowSnapshot): boolean {
  const attemptPhase = snapshot.checkoutAttempt.phase
  const execPhase = snapshot.execution.phase
  return (
    attemptPhase === 'submitting' ||
    attemptPhase === 'unknown' ||
    attemptPhase === 'contract-error' ||
    execPhase === 'confirming' ||
    execPhase === 'checking' ||
    execPhase === 'unknown'
  )
}

/**
 * Pure view-model builder for Step 1 (Transfer Entry screen).
 */
export function computeTransferEntryViewModel(
  snapshot: PaymentFlowSnapshot,
  now: number
): TransferEntryViewModel {
  const { draft, availableBalance, recipient } = snapshot
  const lockedByPendingTransfer = isFlowLockedByPendingExecution(snapshot)

  const availableBalanceLabel =
    typeof availableBalance === 'string' && isValidWireVndString(availableBalance.trim())
      ? formatVnd(normalizeVndIntegerString(availableBalance))
      : null

  const hasTypedQuery = draft.recipientQuery.trim().length > 0
  const queryCheck = hasTypedQuery ? validateRecipientQuery(draft.recipientQuery) : null
  const recipientQueryError =
    queryCheck && !queryCheck.valid ? queryCheck.errorMessage : ''

  const hasTypedAmount = draft.amount.trim().length > 0
  const amountCheck = hasTypedAmount
    ? validateTransferAmountInput(draft.amount, availableBalance)
    : null
  const amountError = amountCheck && !amountCheck.valid ? amountCheck.errorMessage : ''

  const noteCheck = validateTransferNote(draft.note)
  const noteError = !noteCheck.valid ? noteCheck.errorMessage : ''

  const lookupCooldownSeconds =
    snapshot.lookupCooldownUntil > now
      ? Math.ceil((snapshot.lookupCooldownUntil - now) / 1000)
      : 0

  const quoteCooldownSeconds =
    snapshot.quoteCooldownUntil > now
      ? Math.ceil((snapshot.quoteCooldownUntil - now) / 1000)
      : 0

  const canLookup =
    Boolean(snapshot.ownerId) &&
    !lockedByPendingTransfer &&
    Boolean(queryCheck?.valid) &&
    snapshot.lookupStatus !== 'searching' &&
    lookupCooldownSeconds === 0

  const recipientVerifiedForCurrentQuery =
    Boolean(recipient) &&
    recipient?.matchedQuery === draft.recipientQuery.trim() &&
    snapshot.lookupStatus === 'found'

  const fullAmountCheck = validateTransferAmountInput(draft.amount, availableBalance)
  const quoting = snapshot.quoteStatus === 'quoting'

  const canRequestQuote =
    Boolean(snapshot.ownerId) &&
    !lockedByPendingTransfer &&
    recipientVerifiedForCurrentQuery &&
    snapshot.lookupStatus !== 'searching' &&
    fullAmountCheck.valid &&
    noteCheck.valid &&
    !quoting &&
    quoteCooldownSeconds === 0

  return {
    availableBalanceLabel,
    recipientQuery: draft.recipientQuery,
    recipientQueryError,
    lookupStatus: snapshot.lookupStatus,
    lookupError: snapshot.lookupError,
    lookupCooldownSeconds,
    canLookup,
    recipient: recipientVerifiedForCurrentQuery ? recipient : null,
    amount: draft.amount,
    amountError,
    note: draft.note,
    noteError,
    quoteError: snapshot.quoteError,
    quoteCooldownSeconds,
    quoting,
    canRequestQuote,
    lockedByPendingTransfer,
  }
}

/**
 * Pure view-model builder for Step 2 (Quote Review screen).
 * Supports both fresh handoff submission and retrying an indeterminate 'unknown' checkout
 * using its preserved intentSnapshot even after K04 quote expiration.
 */
export function computeQuoteReviewViewModel(
  snapshot: PaymentFlowSnapshot,
  now: number,
  allowCheckoutWithoutCallback: boolean = true
): QuoteReviewViewModel {
  const { draft, recipient, quote, checkoutAttempt } = snapshot
  const quoteCooldownSeconds =
    snapshot.quoteCooldownUntil > now
      ? Math.ceil((snapshot.quoteCooldownUntil - now) / 1000)
      : 0

  const noteCheck = validateTransferNote(draft.note)
  const cleanNote = noteCheck.valid ? noteCheck.normalized : ''
  const submittingCheckout = checkoutAttempt.phase === 'submitting'

  // If checkout is in indeterminate 'unknown' or 'submitting' state, render from preserved intentSnapshot
  if (
    (checkoutAttempt.phase === 'unknown' || checkoutAttempt.phase === 'submitting') &&
    checkoutAttempt.intentSnapshot
  ) {
    const intent = checkoutAttempt.intentSnapshot
    const amountLabel = formatVnd(intent.amount)
    const feeLabel = formatVnd(intent.fee)
    const totalDebitLabel = formatVnd(intent.totalDebit)
    const rows: { label: string; value: string }[] = [
      { label: 'Số tiền chuyển', value: amountLabel },
      { label: 'Phí giao dịch', value: feeLabel },
      { label: 'Tổng trừ ví', value: totalDebitLabel },
    ]
    if (intent.note) {
      rows.push({ label: 'Lời nhắn', value: intent.note })
    }

    return {
      state: 'valid',
      remainingSeconds: quote ? getQuoteRemainingSeconds(quote, now) : 0,
      recipientMaskedName: intent.recipientMaskedName,
      amountLabel,
      feeLabel,
      totalDebitLabel,
      note: intent.note,
      quoteError: snapshot.quoteError,
      checkoutPhase: checkoutAttempt.phase,
      checkoutError: checkoutAttempt.errorMessage,
      quoteCooldownSeconds,
      canRefreshQuote: false,
      canSubmitQuote: !submittingCheckout && allowCheckoutWithoutCallback,
      submittingCheckout,
      handoff: buildP2pQuoteHandoff(snapshot, now),
      rows,
    }
  }

  if (snapshot.quoteStatus === 'quoting') {
    return {
      state: 'quoting',
      remainingSeconds: 0,
      recipientMaskedName: recipient?.maskedName ?? '',
      amountLabel: quote ? formatVnd(quote.amount) : '',
      feeLabel: quote ? formatVnd(quote.fee) : '',
      totalDebitLabel: quote ? formatVnd(quote.totalDebit) : '',
      note: cleanNote,
      quoteError: snapshot.quoteError,
      checkoutPhase: checkoutAttempt.phase,
      checkoutError: checkoutAttempt.errorMessage,
      quoteCooldownSeconds,
      canRefreshQuote: false,
      canSubmitQuote: false,
      submittingCheckout: false,
      handoff: null,
      rows: [],
    }
  }

  const recipientMatchesDraft =
    Boolean(recipient) && recipient?.matchedQuery === draft.recipientQuery.trim()
  const amountCheck = validateTransferAmountInput(draft.amount, snapshot.availableBalance)

  if (!snapshot.ownerId || !recipient || !recipientMatchesDraft || !amountCheck.valid || !quote) {
    const canRequote =
      Boolean(snapshot.ownerId) &&
      recipientMatchesDraft &&
      amountCheck.valid &&
      noteCheck.valid &&
      quoteCooldownSeconds === 0

    return {
      state: 'missing',
      remainingSeconds: 0,
      recipientMaskedName: recipientMatchesDraft && recipient ? recipient.maskedName : '',
      amountLabel: amountCheck.valid ? formatVnd(amountCheck.normalized) : '',
      feeLabel: '',
      totalDebitLabel: '',
      note: cleanNote,
      quoteError: snapshot.quoteError,
      checkoutPhase: checkoutAttempt.phase,
      checkoutError: checkoutAttempt.errorMessage,
      quoteCooldownSeconds,
      canRefreshQuote: canRequote,
      canSubmitQuote: false,
      submittingCheckout: false,
      handoff: null,
      rows: [],
    }
  }

  const remainingSeconds = getQuoteRemainingSeconds(quote, now)
  const handoff = buildP2pQuoteHandoff(snapshot, now)
  const isExpiredOrInvalid = remainingSeconds <= 0 || !handoff

  const amountLabel = formatVnd(quote.amount)
  const feeLabel = formatVnd(quote.fee)
  const totalDebitLabel = formatVnd(quote.totalDebit)

  const rows: { label: string; value: string }[] = [
    { label: 'Số tiền chuyển', value: amountLabel },
    { label: 'Phí giao dịch', value: feeLabel },
    { label: 'Tổng trừ ví', value: totalDebitLabel },
  ]
  if (cleanNote) {
    rows.push({ label: 'Lời nhắn', value: cleanNote })
  }

  return {
    state: isExpiredOrInvalid ? 'expired' : 'valid',
    remainingSeconds,
    recipientMaskedName: recipient.maskedName,
    amountLabel,
    feeLabel,
    totalDebitLabel,
    note: cleanNote,
    quoteError: snapshot.quoteError,
    checkoutPhase: checkoutAttempt.phase,
    checkoutError: checkoutAttempt.errorMessage,
    quoteCooldownSeconds,
    canRefreshQuote: quoteCooldownSeconds === 0,
    canSubmitQuote:
      !isExpiredOrInvalid &&
      Boolean(handoff) &&
      !submittingCheckout &&
      checkoutAttempt.phase !== 'contract-error' &&
      allowCheckoutWithoutCallback,
    submittingCheckout,
    handoff: isExpiredOrInvalid ? null : handoff,
    rows,
  }
}

/**
 * Pure view-model builder for Step 3 (Confirm & PIN Verification screen).
 */
export function computeConfirmViewModel(
  snapshot: PaymentFlowSnapshot,
  now: number,
  hasPinIntegration: boolean
): ConfirmPaymentViewModel {
  const { checkoutAttempt, execution } = snapshot
  const intent = checkoutAttempt.intentSnapshot
  const payment = checkoutAttempt.payment

  if (checkoutAttempt.phase === 'contract-error') {
    return {
      phase: 'contract-error',
      paymentId: payment?.id ?? '',
      recipientMaskedName: intent?.recipientMaskedName ?? '',
      amountLabel: intent ? formatVnd(intent.amount) : '',
      feeLabel: intent ? formatVnd(intent.fee) : '',
      totalDebitLabel: intent ? formatVnd(intent.totalDebit) : '',
      note: intent?.note ?? '',
      holdRemainingSeconds: 0,
      errorMessage:
        checkoutAttempt.errorMessage ||
        'Dữ liệu giao dịch không khớp, vui lòng không thao tác lại; khoản giữ tiền sẽ tự hoàn khi hết hạn.',
      canOpenPin: false,
      pinRequest: null,
      rows: [],
    }
  }

  if (!intent || !payment || !execution.paymentId) {
    return {
      phase: 'missing',
      paymentId: '',
      recipientMaskedName: '',
      amountLabel: '',
      feeLabel: '',
      totalDebitLabel: '',
      note: '',
      holdRemainingSeconds: 0,
      errorMessage: execution.errorMessage || checkoutAttempt.errorMessage,
      canOpenPin: false,
      pinRequest: null,
      rows: [],
    }
  }

  const canonicalAmount = payment.amount
  const amountLabel = formatVnd(canonicalAmount)
  const feeLabel = formatVnd(intent.fee)
  const totalDebitLabel = formatVnd(
    (BigInt(canonicalAmount) + BigInt(intent.fee)).toString()
  )
  const holdRemainingSeconds = getHoldRemainingSeconds(payment, now)

  const rows: { label: string; value: string }[] = [
    { label: 'Mã giao dịch', value: payment.id },
    { label: 'Số tiền chuyển', value: amountLabel },
    { label: 'Phí giao dịch', value: feeLabel },
    { label: 'Tổng trừ ví', value: totalDebitLabel },
  ]
  if (intent.note) {
    rows.push({ label: 'Lời nhắn', value: intent.note })
  }

  const pinRequest: PaymentPinRequest | null = execution.activePinRequestId
    ? {
        requestId: execution.activePinRequestId,
        paymentId: payment.id,
        amount: canonicalAmount,
        recipientMaskedName: intent.recipientMaskedName,
        fee: intent.fee,
        totalDebit: (BigInt(canonicalAmount) + BigInt(intent.fee)).toString(),
        holdExpiresAt: payment.holdExpiresAt,
      }
    : null

  let phase: ConfirmPaymentViewModel['phase']
  if (execution.phase === 'confirming') {
    phase = 'confirming'
  } else if (execution.phase === 'checking') {
    phase = 'checking'
  } else if (!hasPinIntegration) {
    phase = 'awaiting-d05'
  } else if (execution.phase === 'pin-required') {
    phase = 'pin-required'
  } else {
    phase = 'awaiting-pin'
  }

  return {
    phase,
    paymentId: payment.id,
    recipientMaskedName: intent.recipientMaskedName,
    amountLabel,
    feeLabel,
    totalDebitLabel,
    note: intent.note,
    holdRemainingSeconds,
    errorMessage: execution.errorMessage,
    canOpenPin:
      hasPinIntegration &&
      Boolean(pinRequest) &&
      (execution.phase === 'awaiting-pin' || execution.phase === 'pin-required'),
    pinRequest,
    rows,
  }
}

function describeStatusMetadata(
  rawStatus: string,
  execPhase: PaymentFlowSnapshot['execution']['phase'],
  fallbackMessage: string
): {
  category: PaymentReceiptViewModel['category']
  tone: ReceiptTone
  badgeLabel: string
  title: string
  message: string
} {
  if (execPhase === 'unknown') {
    return {
      category: 'unknown',
      tone: 'neutral',
      badgeLabel: 'Chưa rõ kết quả',
      title: 'Chưa xác định kết quả giao dịch',
      message:
        fallbackMessage ||
        'Không thực hiện lại giao dịch mới. Bấm Kiểm tra lại trạng thái hoặc xem Lịch sử ví để cập nhật kết quả.',
    }
  }

  switch (rawStatus) {
    case 'SUCCESS':
      return {
        category: 'success',
        tone: 'success',
        badgeLabel: 'Thành công',
        title: 'Chuyển tiền thành công',
        message: 'Biên lai điện tử FinVault · Giao dịch đã được ghi nhận hoàn tất.',
      }
    case 'FAILED':
      return {
        category: 'closed',
        tone: 'error',
        badgeLabel: 'Thất bại',
        title: 'Giao dịch không thành công',
        message:
          fallbackMessage ||
          'Khoản tạm giữ (nếu có) đã được giải tỏa. Kiểm tra số dư ví trước khi thực hiện lại.',
      }
    case 'CANCELLED':
      return {
        category: 'closed',
        tone: 'neutral',
        badgeLabel: 'Đã hủy',
        title: 'Giao dịch đã bị hủy',
        message: 'Giao dịch đã hủy và khoản tạm giữ đã được giải phóng về ví.',
      }
    case 'EXPIRED':
      return {
        category: 'closed',
        tone: 'warning',
        badgeLabel: 'Hết hạn giữ tiền',
        title: 'Giao dịch đã hết hạn',
        message: 'Quá thời hạn xác nhận mã PIN. Khoản tạm giữ đã được hoàn lại vào số dư khả dụng.',
      }
    case 'REFUNDED':
      return {
        category: 'closed',
        tone: 'neutral',
        badgeLabel: 'Đã hoàn tiền',
        title: 'Giao dịch đã hoàn tiền về ví',
        message: 'Toàn bộ số tiền của giao dịch này đã được hoàn trả về ví nguồn.',
      }
    case 'REFUND_FAILED':
      return {
        category: 'closed',
        tone: 'error',
        badgeLabel: 'Hoàn tiền cần hỗ trợ',
        title: 'Hoàn tiền gặp sự cố đối soát',
        message: 'Quá trình hoàn tiền tự động cần đối soát thủ công. Vui lòng liên hệ bộ phận hỗ trợ kèm mã giao dịch.',
      }
    case 'REFUNDING':
      return {
        category: 'processing',
        tone: 'warning',
        badgeLabel: 'Đang hoàn tiền',
        title: 'Giao dịch đang hoàn tiền',
        message: 'Hệ thống đang thực hiện hoàn tiền về ví nguồn. Không tạo giao dịch thay thế lúc này.',
      }
    case 'PROCESSING':
      return {
        category: 'processing',
        tone: 'warning',
        badgeLabel: 'Đang xử lý',
        title: 'Giao dịch đang đối soát',
        message: 'Hệ thống đang hoàn tất hạch toán. Vui lòng kiểm tra lại trạng thái sau giây lát.',
      }
    case 'PENDING':
      return {
        category: 'processing',
        tone: 'warning',
        badgeLabel: 'Chờ xử lý',
        title: 'Giao dịch đang chờ xử lý',
        message: 'Đơn thanh toán vẫn đang ở trạng thái chờ trên máy chủ. Không tạo khoản chuyển mới.',
      }
    default:
      return {
        category: 'unknown',
        tone: 'neutral',
        badgeLabel: 'Chưa rõ kết quả',
        title: 'Chưa xác định kết quả giao dịch',
        message:
          fallbackMessage ||
          'Trạng thái giao dịch chưa xác định. Vui lòng bấm Kiểm tra lại trạng thái.',
      }
  }
}

/**
 * Pure view-model builder for Step 4 (Live Payment Receipt screen).
 * Builds strictly from real payment record + CheckoutIntentSnapshot (never 60.000 ₫ or DEMO-P2P-001).
 */
export function computePaymentReceiptViewModel(
  snapshot: PaymentFlowSnapshot
): PaymentReceiptViewModel {
  const { checkoutAttempt, execution } = snapshot
  const intent = checkoutAttempt.intentSnapshot
  const record = execution.record
  const checkoutPayment = checkoutAttempt.payment

  const paymentId = record?.id ?? execution.paymentId ?? checkoutPayment?.id ?? ''
  if (!paymentId) {
    return {
      hasReceipt: false,
      paymentId: '',
      rawStatus: '',
      category: 'unknown',
      tone: 'neutral',
      badgeLabel: 'Chưa có giao dịch',
      title: 'Không tìm thấy biên lai giao dịch',
      message: 'Chưa có giao dịch hoạt động trong phiên hiện tại.',
      amountHeadline: '',
      recipientMaskedName: '',
      timeLabel: '',
      rows: [],
      canCheckStatus: false,
      checkingStatus: false,
      canStartNewTransfer: true,
    }
  }

  const rawStatus = record?.status ?? checkoutPayment?.status ?? 'UNKNOWN'
  const canonicalAmount = record?.amount ?? checkoutPayment?.amount ?? intent?.amount ?? '0'
  const fee = intent?.fee ?? '0'
  const totalDebit = (BigInt(canonicalAmount) + BigInt(fee)).toString()
  const recipientMaskedName = intent?.recipientMaskedName ?? 'Người nhận FinVault'
  const note = intent?.note ?? ''
  const timeIso = record?.updatedAt ?? record?.createdAt ?? null
  const timeLabel = formatPaymentVietnamTime(timeIso)

  const meta = describeStatusMetadata(rawStatus, execution.phase, execution.errorMessage)
  const amountFormatted = formatVnd(totalDebit)
  const amountHeadline =
    meta.category === 'success' ? `−${amountFormatted}` : amountFormatted

  const rows: { label: string; value: string }[] = [
    { label: 'Mã giao dịch', value: paymentId },
    { label: 'Trạng thái', value: meta.badgeLabel },
    { label: 'Thời gian', value: timeLabel },
    { label: 'Người thụ hưởng', value: recipientMaskedName },
    { label: 'Số tiền chuyển', value: formatVnd(canonicalAmount) },
    { label: 'Phí giao dịch', value: formatVnd(fee) },
    { label: 'Tổng trừ ví', value: amountFormatted },
    { label: 'Phương thức', value: 'Ví điện tử FinVault' },
  ]
  if (note) {
    rows.push({ label: 'Lời nhắn', value: note })
  }

  const checkingStatus = execution.phase === 'checking' || execution.phase === 'confirming'
  const isTerminal = meta.category === 'success' || meta.category === 'closed'

  return {
    hasReceipt: true,
    paymentId,
    rawStatus,
    category: meta.category,
    tone: meta.tone,
    badgeLabel: meta.badgeLabel,
    title: meta.title,
    message: meta.message,
    amountHeadline,
    recipientMaskedName,
    timeLabel,
    rows,
    canCheckStatus: !isTerminal && !checkingStatus,
    checkingStatus,
    canStartNewTransfer: isTerminal && !checkingStatus,
  }
}

export interface PaymentTransportDeps {
  getOwnerId?: () => string | null | undefined
  lookupUser?: (query: string, signal?: AbortSignal) => Promise<unknown>
  requestQuote?: (
    payload: { destinationUserId: string; amount: string },
    signal?: AbortSignal
  ) => Promise<unknown>
  checkoutP2p?: (
    payload: { destinationUserId: string; amount: string; note?: string },
    idempotencyKey: string,
    signal?: AbortSignal
  ) => Promise<unknown>
  confirmPayment?: (
    paymentId: string,
    authHeaderToken: string,
    signal?: AbortSignal
  ) => Promise<unknown>
  getPaymentById?: (paymentId: string, signal?: AbortSignal) => Promise<unknown>
  refreshWalletData?: (ownerId: string, scope: { wallet: boolean; ledger: boolean }) => Promise<void>
  generateIdempotencyKey?: () => string
  now?: () => number
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
}

/**
 * Calls GET /api/users/lookup with Contract C06 pre/post owner verification and self-transfer guard.
 */
export async function lookupRecipientByQuery(
  params: { expectedOwnerId: string; query: string; signal?: AbortSignal },
  deps?: PaymentTransportDeps
): Promise<{ authUserId: string; maskedName: string }> {
  const { expectedOwnerId, query, signal } = params
  if (!expectedOwnerId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
  }

  let resolveOwnerId: () => string | null | undefined
  let lookupFn: (q: string, sig?: AbortSignal) => Promise<unknown>

  if (deps?.lookupUser) {
    resolveOwnerId = deps.getOwnerId ?? (() => expectedOwnerId)
    lookupFn = deps.lookupUser
  } else {
    const runtimeApi = await import('../../lib/api')
    resolveOwnerId = deps?.getOwnerId ?? (() => runtimeApi.mobileSessionStore.getUserId())
    lookupFn = (q: string, sig?: AbortSignal) => runtimeApi.api.users.lookup(q, sig)
  }

  if ((resolveOwnerId() || null) !== expectedOwnerId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
  }

  const raw = await lookupFn(query, signal)

  if ((resolveOwnerId() || null) !== expectedOwnerId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
  }

  const parsed = parseRecipientLookupDto(raw)

  if (parsed.authUserId.toLowerCase() === expectedOwnerId.trim().toLowerCase()) {
    throw new ApiError(
      400,
      'SELF_TRANSFER_NOT_ALLOWED',
      'Không thể chuyển tiền cho chính mình.'
    )
  }

  return parsed
}

/**
 * Calls POST /api/payments/p2p/quote with Contract C06 pre/post owner verification and Contract C07 quote validation.
 */
export async function requestP2pQuote(
  params: {
    expectedOwnerId: string
    destinationUserId: string
    amount: string
    receivedAt: number
    signal?: AbortSignal
  },
  deps?: PaymentTransportDeps
): Promise<P2pQuoteData> {
  const { expectedOwnerId, destinationUserId, amount, signal } = params
  if (!expectedOwnerId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
  }

  if (destinationUserId.trim().toLowerCase() === expectedOwnerId.trim().toLowerCase()) {
    throw new ApiError(
      400,
      'SELF_TRANSFER_NOT_ALLOWED',
      'Không thể chuyển tiền cho chính mình.'
    )
  }

  let resolveOwnerId: () => string | null | undefined
  let quoteFn: (
    payload: { destinationUserId: string; amount: string },
    sig?: AbortSignal
  ) => Promise<unknown>

  if (deps?.requestQuote) {
    resolveOwnerId = deps.getOwnerId ?? (() => expectedOwnerId)
    quoteFn = deps.requestQuote
  } else {
    const runtimeApi = await import('../../lib/api')
    resolveOwnerId = deps?.getOwnerId ?? (() => runtimeApi.mobileSessionStore.getUserId())
    quoteFn = (payload, sig) => runtimeApi.api.payments.p2pQuote(payload, sig)
  }

  if ((resolveOwnerId() || null) !== expectedOwnerId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
  }

  const normalizedAmount = normalizeVndIntegerString(amount)
  const raw = await quoteFn(
    { destinationUserId: destinationUserId.trim(), amount: normalizedAmount },
    signal
  )

  if ((resolveOwnerId() || null) !== expectedOwnerId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
  }

  const dto = parseP2pQuoteDto(raw)
  const effectiveReceivedAt = deps?.now ? deps.now() : params.receivedAt
  return adaptP2pQuote(dto, destinationUserId, normalizedAmount, effectiveReceivedAt)
}

/**
 * Calls POST /api/payments/p2p/checkout with Idempotency-Key header and C06 owner check.
 */
export async function executeP2pCheckoutRequest(
  params: {
    expectedOwnerId: string
    destinationUserId: string
    amount: string
    note?: string
    idempotencyKey: string
    signal?: AbortSignal
  },
  deps?: PaymentTransportDeps
): Promise<P2pCheckoutWireDto> {
  const { expectedOwnerId, destinationUserId, amount, note, idempotencyKey, signal } = params
  if (!expectedOwnerId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
  }

  let resolveOwnerId: () => string | null | undefined
  let checkoutFn: (
    payload: { destinationUserId: string; amount: string; note?: string },
    key: string,
    sig?: AbortSignal
  ) => Promise<unknown>

  if (deps?.checkoutP2p) {
    resolveOwnerId = deps.getOwnerId ?? (() => expectedOwnerId)
    checkoutFn = deps.checkoutP2p
  } else {
    const runtimeApi = await import('../../lib/api')
    resolveOwnerId = deps?.getOwnerId ?? (() => runtimeApi.mobileSessionStore.getUserId())
    checkoutFn = (payload, key, sig) =>
      runtimeApi.api.payments.p2pCheckout(payload, key, sig)
  }

  if ((resolveOwnerId() || null) !== expectedOwnerId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
  }

  const cleanNote = note && note.trim().length > 0 ? note.trim() : undefined
  const raw = await checkoutFn(
    {
      destinationUserId: destinationUserId.trim(),
      amount: normalizeVndIntegerString(amount),
      ...(cleanNote ? { note: cleanNote } : {}),
    },
    idempotencyKey,
    signal
  )

  if ((resolveOwnerId() || null) !== expectedOwnerId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
  }

  return parseP2pCheckoutDto(raw)
}

/**
 * Calls POST /api/payments/:id/confirm passing X-Transaction-Token header only (body {}).
 * Never stores the token anywhere outside the immediate transport call.
 */
export async function executePaymentConfirmRequest(
  params: {
    expectedOwnerId: string
    paymentId: string
    authHeaderToken: string
    signal?: AbortSignal
  },
  deps?: PaymentTransportDeps
): Promise<{ status: string; record: PaymentRecordDto | null }> {
  const { expectedOwnerId, paymentId, authHeaderToken, signal } = params
  if (!expectedOwnerId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
  }

  let resolveOwnerId: () => string | null | undefined
  let confirmFn: (id: string, tok: string, sig?: AbortSignal) => Promise<unknown>

  if (deps?.confirmPayment) {
    resolveOwnerId = deps.getOwnerId ?? (() => expectedOwnerId)
    confirmFn = deps.confirmPayment
  } else {
    const runtimeApi = await import('../../lib/api')
    resolveOwnerId = deps?.getOwnerId ?? (() => runtimeApi.mobileSessionStore.getUserId())
    confirmFn = (id, tok, sig) => runtimeApi.api.payments.confirm(id, tok, sig)
  }

  if ((resolveOwnerId() || null) !== expectedOwnerId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
  }

  const raw = await confirmFn(paymentId, authHeaderToken, signal)

  if ((resolveOwnerId() || null) !== expectedOwnerId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
  }

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new PaymentContractError(
      'INVALID_CONFIRM_RESPONSE',
      'Phản hồi xác nhận giao dịch không đúng định dạng.'
    )
  }

  const body = raw as Record<string, unknown>
  if (typeof body.status !== 'string' || body.status.trim().length === 0) {
    throw new PaymentContractError(
      'INVALID_CONFIRM_STATUS',
      'Trạng thái xác nhận giao dịch không hợp lệ.',
      'status'
    )
  }

  let parsedRecord: PaymentRecordDto | null = null
  if ('id' in body && 'userId' in body && 'amount' in body && 'createdAt' in body) {
    try {
      parsedRecord = parsePaymentRecordDto(body)
    } catch {
      parsedRecord = null
    }
  }

  return {
    status: body.status.trim(),
    record: parsedRecord,
  }
}

/**
 * Calls GET /api/payments/:id with C06 owner verification on both session and returned Payment.userId.
 */
export async function fetchPaymentRecordById(
  params: {
    expectedOwnerId: string
    paymentId: string
    signal?: AbortSignal
  },
  deps?: PaymentTransportDeps
): Promise<PaymentRecordDto> {
  const { expectedOwnerId, paymentId, signal } = params
  if (!expectedOwnerId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
  }

  let resolveOwnerId: () => string | null | undefined
  let getByIdFn: (id: string, sig?: AbortSignal) => Promise<unknown>

  if (deps?.getPaymentById) {
    resolveOwnerId = deps.getOwnerId ?? (() => expectedOwnerId)
    getByIdFn = deps.getPaymentById
  } else {
    const runtimeApi = await import('../../lib/api')
    resolveOwnerId = deps?.getOwnerId ?? (() => runtimeApi.mobileSessionStore.getUserId())
    getByIdFn = (id, sig) => runtimeApi.api.payments.getById(id, sig)
  }

  if ((resolveOwnerId() || null) !== expectedOwnerId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
  }

  const raw = await getByIdFn(paymentId, signal)

  if ((resolveOwnerId() || null) !== expectedOwnerId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
  }

  const record = parsePaymentRecordDto(raw)
  if (record.id.toLowerCase() !== paymentId.trim().toLowerCase()) {
    throw new PaymentContractError(
      'PAYMENT_ID_MISMATCH',
      'Mã giao dịch phản hồi không khớp với giao dịch đang kiểm tra.',
      'id'
    )
  }
  if (record.userId.toLowerCase() !== expectedOwnerId.trim().toLowerCase()) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi. Vui lòng thử lại.')
  }

  return record
}
