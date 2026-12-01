import { ApiError, type ApiErrorDetails } from '@finvault/api-client'
import { errorMessage as formatApiError } from '../../lib/errors'
import { formatVnd } from '../../lib/money'
import {
  isValidWireVndString,
  parseP2pQuoteDto,
  parseRecipientLookupDto,
  PaymentContractError,
  stripWireVndSuffix,
  validateRecipientQuery,
  validateTransferAmountInput,
  validateTransferNote,
} from './payment.schema'
import type {
  P2pQuoteData,
  P2pQuoteHandoff,
  P2pQuoteWireDto,
  PaymentFlowSnapshot,
  QuoteReviewViewModel,
  TransferEntryViewModel,
} from './types'

export const QUOTE_FALLBACK_TTL_MS = 60_000
export const QUOTE_MAX_REASONABLE_TTL_MS = 5 * 60 * 1000
export const DEFAULT_LOOKUP_COOLDOWN_MS = 60_000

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

/**
 * Classifies lookup and quote errors into clean Vietnamese messages.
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
        return 'Không thể chuyển tiền cho chính mình.'
      case 'RECIPIENT_NOT_FOUND':
        return 'Không tìm thấy người nhận hợp lệ (tài khoản chưa đăng ký hoặc là chính bạn).'
      case 'DESTINATION_WALLET_NOT_FOUND':
        return 'Người nhận chưa kích hoạt ví FinVault.'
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
    if (error.status === 422) {
      return (
        formatLimitExceededDetails(error.details) ??
        'Dữ liệu giao dịch không hợp lệ hoặc vượt hạn mức.'
      )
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
 * Adapts a validated P2pQuoteWireDto into P2pQuoteData:
 * - Verifies exact destinationUserId and BigInt amount match against the request (Contract C07).
 * - Computes totalDebit = amount + fee using BigInt.
 * - Handles device clock skew: if (expiresAt - receivedAt) <= 0 or > 5 minutes,
 *   applies localDeadline = receivedAt + QUOTE_FALLBACK_TTL_MS (60s) instead of falsely expiring.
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

export function getQuoteRemainingSeconds(
  quote: P2pQuoteData | null | undefined,
  now: number
): number {
  if (!quote) return 0
  const remainingMs = quote.deadline - now
  if (remainingMs <= 0) return 0
  return Math.ceil(remainingMs / 1000)
}

/**
 * Builds the clean P2pQuoteHandoff object iff:
 * - ownerId and verified recipient exist,
 * - draft recipientQuery still matches the verified recipient's matchedQuery,
 * - draft amount is valid and matches quote.amount,
 * - quote.destinationUserId matches recipient.authUserId,
 * - draft note is valid (<= 255 chars),
 * - and now < quote.deadline.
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

/**
 * Pure view-model builder for Step 1 (Transfer Entry screen).
 */
export function computeTransferEntryViewModel(
  snapshot: PaymentFlowSnapshot,
  now: number
): TransferEntryViewModel {
  const { draft, availableBalance, recipient } = snapshot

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
  }
}

/**
 * Pure view-model builder for Step 2 (Quote Review screen).
 */
export function computeQuoteReviewViewModel(
  snapshot: PaymentFlowSnapshot,
  now: number,
  hasSubmitCallback: boolean = false
): QuoteReviewViewModel {
  const { draft, recipient, quote } = snapshot
  const quoteCooldownSeconds =
    snapshot.quoteCooldownUntil > now
      ? Math.ceil((snapshot.quoteCooldownUntil - now) / 1000)
      : 0

  const noteCheck = validateTransferNote(draft.note)
  const cleanNote = noteCheck.valid ? noteCheck.normalized : ''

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
      quoteCooldownSeconds,
      canRefreshQuote: false,
      canSubmitQuote: false,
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
      quoteCooldownSeconds,
      canRefreshQuote: canRequote,
      canSubmitQuote: false,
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
    quoteCooldownSeconds,
    canRefreshQuote: quoteCooldownSeconds === 0,
    canSubmitQuote: !isExpiredOrInvalid && Boolean(handoff) && hasSubmitCallback,
    handoff: isExpiredOrInvalid ? null : handoff,
    rows,
  }
}

export interface PaymentTransportDeps {
  getOwnerId?: () => string | null | undefined
  lookupUser?: (query: string, signal?: AbortSignal) => Promise<unknown>
  requestQuote?: (
    payload: { destinationUserId: string; amount: string },
    signal?: AbortSignal
  ) => Promise<unknown>
  now?: () => number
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
