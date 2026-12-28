import axios from 'axios'
import { ApiError, normalizeAxiosError, unwrap, type ApiResponse } from '@finvault/api-client'
import { api } from '../../lib/api'
import { errorMessage } from '../../lib/errors'
import { formatVnd } from '../../lib/money'
import type {
  AvailableVoucher,
  MyVouchersQueryParams,
  UserVoucher,
  Voucher,
  VoucherPaymentType,
  VoucherPreviewRequest,
  VoucherPreviewResponse,
} from './voucher.types'

export async function getAvailableVouchers(paymentType?: VoucherPaymentType): Promise<AvailableVoucher[]> {
  try {
    const response = await api.http.get<ApiResponse<AvailableVoucher[]>>('/vouchers', {
      params: paymentType ? { paymentType } : undefined,
    })
    return unwrap(response.data)
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}

export async function claimVoucher(code: string): Promise<UserVoucher> {
  try {
    const response = await api.http.post<ApiResponse<UserVoucher>>(
      `/vouchers/${encodeURIComponent(code.trim().toUpperCase())}/claim`
    )
    return unwrap(response.data)
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}

export async function getMyVouchers(params?: MyVouchersQueryParams): Promise<UserVoucher[]> {
  try {
    const response = await api.http.get<ApiResponse<UserVoucher[]>>('/vouchers/me', {
      params: params
        ? {
            ...(params.status ? { status: params.status } : {}),
            ...(params.paymentType ? { paymentType: params.paymentType } : {}),
            ...(params.amount ? { amount: params.amount } : {}),
          }
        : undefined,
    })
    return unwrap(response.data)
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}

export async function previewVoucher(payload: VoucherPreviewRequest): Promise<VoucherPreviewResponse> {
  try {
    const response = await api.http.post<ApiResponse<VoucherPreviewResponse>>('/vouchers/preview', payload)
    return unwrap(response.data)
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}

const VOUCHER_ERROR_MESSAGES: Record<string, string> = {
  VOUCHER_NOT_FOUND: 'Mã voucher không tồn tại hoặc chưa được kích hoạt.',
  VOUCHER_INACTIVE: 'Voucher hiện đang tạm dừng sử dụng.',
  VOUCHER_NOT_STARTED: 'Voucher chưa đến thời gian áp dụng.',
  VOUCHER_EXPIRED: 'Voucher đã hết hạn sử dụng.',
  VOUCHER_OUT_OF_STOCK: 'Voucher đã hết lượt phát hành.',
  VOUCHER_LIMIT_REACHED: 'Bạn đã lưu tối đa lượt cho phép của voucher này.',
  VOUCHER_ALREADY_CLAIMED: 'Bạn đã lưu voucher này rồi.',
  VOUCHER_NOT_CLAIMED: 'Bạn cần lưu voucher trước khi sử dụng.',
  VOUCHER_MIN_ORDER_NOT_MET: 'Giá trị đơn hàng chưa đạt mức tối thiểu để áp dụng voucher.',
  VOUCHER_TYPE_NOT_APPLICABLE: 'Voucher không áp dụng cho loại giao dịch này.',
  VOUCHER_ALREADY_USED: 'Voucher này đã được sử dụng.',
}

export function voucherErrorMessage(error: unknown): string {
  const code =
    error instanceof ApiError
      ? error.code
      : error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
        ? error.code
        : ''
  if (code && VOUCHER_ERROR_MESSAGES[code]) return VOUCHER_ERROR_MESSAGES[code]
  return errorMessage(error)
}

export function formatVoucherBenefit(voucher: Pick<Voucher, 'discountType' | 'discountValue' | 'maxDiscountAmount'>): string {
  if (voucher.discountType === 'PERCENT') {
    const pct = voucher.discountValue.replace(/\.00$/, '')
    if (voucher.maxDiscountAmount && /^\d+/.test(voucher.maxDiscountAmount)) {
      return `Giảm ${pct}% (tối đa ${formatVnd(voucher.maxDiscountAmount.replace(/\.00$/, ''))})`
    }
    return `Giảm ${pct}%`
  }
  return `Giảm ${formatVnd(voucher.discountValue.replace(/\.00$/, ''))}`
}

const PAYMENT_TYPE_LABELS: Record<string, string> = {
  MERCHANT_QR: 'Quét QR',
  PHONE_TOPUP: 'Nạp điện thoại',
  BILL_PAYMENT: 'Hóa đơn',
  CARD_TOPUP: 'Thẻ cào',
  BUS_TICKET: 'Vé xe buýt',
  TRAIN_TICKET: 'Vé tàu hỏa',
  MOVIE_TICKET: 'Vé xem phim',
}

export function formatApplicableTypes(types: string[]): string {
  if (!types || types.length === 0) return 'Tất cả dịch vụ'
  return types.map((item) => PAYMENT_TYPE_LABELS[item] ?? item).join(', ')
}

export function formatVoucherDate(value: string): string {
  const ts = Date.parse(value)
  if (!Number.isFinite(ts)) return ''
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(ts)
}
