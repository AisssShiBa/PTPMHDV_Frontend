import { ApiError } from '@finvault/api-client'
import { tryCreateSecureUuid } from '../../lib/secureUuid'
import type { TopupCorrelation, TopupStatus } from './types'

export const TOPUP_MIN_VND = 10_000n
export const TOPUP_MAX_VND = 100_000_000n
export const TOPUP_PRESETS = ['50000', '100000', '200000', '500000', '1000000'] as const

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const TXN_REF_REGEX = /^NAP[A-Z0-9]{1,64}$/

export function isTopupTerminal(status: TopupStatus): boolean {
  return status === 'APPROVED' || status === 'FAILED' || status === 'REJECTED' || status === 'EXPIRED'
}

export function validateTopupAmount(raw: string): { ok: true; amount: string } | { ok: false; message: string } {
  const trimmed = raw.trim()
  if (!/^[1-9]\d{0,8}$/.test(trimmed)) {
    return { ok: false, message: 'Vui lòng nhập số tiền nguyên VND hợp lệ (từ 10.000đ đến 100.000.000đ).' }
  }
  const value = BigInt(trimmed)
  if (value < TOPUP_MIN_VND || value > TOPUP_MAX_VND) {
    return { ok: false, message: 'Số tiền nạp phải từ 10.000đ đến 100.000.000đ.' }
  }
  return { ok: true, amount: value.toString() }
}

export function formatVndAmount(amount: string): string {
  const clean = amount.replace(/\.0+$/, '')
  if (!/^\d+$/.test(clean)) return amount
  return clean.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' đ'
}

const PAYOS_CHECKOUT_ORIGIN = 'https://pay.payos.vn'
const PAYOS_CHECKOUT_PATH = /^\/web\/[A-Za-z0-9_-]+$/

/**
 * Validates the VNPAY or PayOS paymentUrl against the exact approved HTTPS endpoint.
 */
export function validateTopupRedirectUrl(rawUrl: string, approvedEndpoint?: string): URL {
  const expectedRaw = (approvedEndpoint ?? '').trim()
  try {
    const target = new URL(rawUrl)
    if (
      target.protocol !== 'https:' ||
      target.username ||
      target.password ||
      target.hash
    ) {
      throw new Error('Untrusted redirect')
    }
    if (
      target.origin === PAYOS_CHECKOUT_ORIGIN &&
      PAYOS_CHECKOUT_PATH.test(target.pathname)
    ) {
      return target
    }
    const approved = new URL(expectedRaw)
    if (
      approved.protocol !== 'https:' ||
      approved.username ||
      approved.password ||
      approved.search ||
      approved.hash ||
      target.origin !== approved.origin ||
      target.pathname !== approved.pathname
    ) {
      throw new Error('Untrusted redirect')
    }
    return target
  } catch {
    throw new ApiError(
      400,
      'FUNDING_REDIRECT_UNTRUSTED',
      'Liên kết thanh toán không khớp cấu hình an toàn của hệ thống.'
    )
  }
}

function generateUuid(): string {
  const uuid = tryCreateSecureUuid()
  if (uuid) return uuid
  throw new ApiError(0, 'MISSING_CSPRNG_UUID', 'Thiết bị không hỗ trợ tạo mã giao dịch an toàn.')
}

/**
 * Maintains one immutable Idempotency-Key per topup intent so create retries
 * after ambiguous failures/timeouts always send the exact same key and amount.
 */
export function createTopupIntent() {
  let lockedAmount: string | undefined
  let key: string | undefined
  let busy = false

  return {
    acquire(amount: string): string {
      if (busy) {
        throw new ApiError(409, 'TOPUP_BUSY', 'Đang xử lý yêu cầu nạp tiền, vui lòng chờ.')
      }
      if (lockedAmount !== undefined && lockedAmount !== amount) {
        throw new ApiError(
          400,
          'FUNDING_INTENT_CHANGED',
          'Không thể đổi số tiền cho giao dịch đang chờ kiểm tra. Vui lòng tạo giao dịch mới.'
        )
      }
      lockedAmount = amount
      key ??= generateUuid()
      busy = true
      return key
    },
    release() {
      busy = false
    },
    currentKey(): string | undefined {
      return key
    },
    reset() {
      if (busy) return
      lockedAmount = undefined
      key = undefined
    }
  }
}

/**
 * Extracts only correlation identifiers (`topupId` / `vnp_TxnRef`) from a mobile
 * deep-link or callback URL. Never trusts return query flags (like vnp_ResponseCode=00)
 * as proof of credit; server GET /payments/topups/:id is the sole source of truth.
 */
export function extractTopupCorrelation(urlOrSearch: string): TopupCorrelation {
  const trimmed = urlOrSearch.trim()
  if (!trimmed) return {}
  let params: URLSearchParams
  try {
    if (trimmed.includes('://')) {
      params = new URL(trimmed).searchParams
    } else {
      params = new URLSearchParams(trimmed.startsWith('?') ? trimmed.slice(1) : trimmed)
    }
  } catch {
    return {}
  }

  const rawTopupId = params.get('topupId')?.trim()
  const rawTxnRef = params.get('vnp_TxnRef')?.trim()
  return {
    ...(rawTopupId && UUID_REGEX.test(rawTopupId) ? { topupId: rawTopupId } : {}),
    ...(rawTxnRef && TXN_REF_REGEX.test(rawTxnRef) ? { vnpTxnRef: rawTxnRef } : {})
  }
}

export function isAmbiguousTopupError(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false
  return error.isTimeout || error.isNetwork || error.status === 0 || error.status >= 500 || error.status === 408 || error.status === 429
}
