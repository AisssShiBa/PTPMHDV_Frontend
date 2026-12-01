import { ApiError } from '@finvault/api-client'
import type { CashOutRecord, CashOutStatus, CreateCashOutInput } from './types'

export const CASHOUT_MAX_DIGITS = 18
export const CASHOUT_DESTINATION_MAX_LENGTH = 255

export function isCashOutTerminal(status: CashOutStatus): boolean {
  return status === 'SUCCEEDED' || status === 'FAILED'
}

export function isCashOutInProgress(status: CashOutStatus): boolean {
  return status === 'HOLDING' || status === 'PAYOUT_PENDING'
}

/**
 * Validates C09 cash-out input:
 * - amount: positive whole VND integer string (max 18 digits, BigInt checked)
 * - destination: optional free-form text (max 255 chars), never a fake mandatory bank form
 */
export function validateCashOutInput(input: {
  amount: string
  destination?: string
}): { ok: true; payload: CreateCashOutInput } | { ok: false; message: string } {
  const trimmedAmount = input.amount.trim()
  if (!/^\d+$/.test(trimmedAmount) || trimmedAmount.length > CASHOUT_MAX_DIGITS) {
    return { ok: false, message: 'Số tiền rút phải là số nguyên VND hợp lệ (tối đa 18 chữ số).' }
  }
  const amountValue = BigInt(trimmedAmount)
  if (amountValue <= 0n) {
    return { ok: false, message: 'Số tiền rút phải lớn hơn 0 VND.' }
  }

  const trimmedDest = input.destination?.trim() ?? ''
  if (trimmedDest.length > CASHOUT_DESTINATION_MAX_LENGTH) {
    return { ok: false, message: 'Thông tin đích rút tiền tối đa 255 ký tự.' }
  }

  const payload: CreateCashOutInput = {
    amount: amountValue.toString(),
    ...(trimmedDest.length > 0 ? { destination: trimmedDest } : {})
  }
  return { ok: true, payload }
}

/**
 * Strictly binds PIN verification to cashout.id (paymentId) and server amount per C09.
 */
export function buildCashOutPinVerifyPayload(
  order: Pick<CashOutRecord, 'id' | 'amount'>,
  pin: string
): { pin: string; paymentId: string; amount: string } {
  return {
    pin: pin.trim(),
    paymentId: order.id,
    amount: order.amount.replace(/\.0+$/, '')
  }
}

const FAILURE_REASON_MESSAGES: Record<string, string> = {
  INSUFFICIENT_FUNDS: 'Số dư khả dụng không đủ để thực hiện lệnh rút tiền.',
  LIMIT_EXCEEDED: 'Lệnh rút tiền vượt quá hạn mức giao dịch hiện tại.',
  PAYOUT_FAILED: 'Ngân hàng mô phỏng từ chối chi hộ; tiền tạm giữ đã được hoàn lại.',
  BANK_REJECTED: 'Ngân hàng mô phỏng từ chối chi hộ; tiền tạm giữ đã được hoàn lại.',
  HOLD_EXPIRED: 'Lệnh tạm giữ đã hết hạn xử lý.',
  WALLET_LOCKED: 'Ví đang bị khóa, không thể thực hiện rút tiền.'
}

export function formatCashOutFailureReason(code: string | null | undefined): string {
  if (!code) return 'Lệnh rút tiền thất bại. Tiền tạm giữ đã được hoàn về ví.'
  return FAILURE_REASON_MESSAGES[code] ?? 'Lệnh rút tiền thất bại. Tiền tạm giữ đã được hoàn về ví.'
}

function generateUuid(): string {
  const cryptoObj = globalThis.crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  const hex = (n: number) => Math.floor(Math.random() * n).toString(16)
  return `00000000-0000-4000-8000-${Date.now().toString(16).slice(-8).padStart(8, '0')}${hex(0xffff).padStart(4, '0')}`
}

/**
 * Holds one immutable Idempotency-Key per cash-out create intent so retries
 * after ambiguous timeout always reuse the exact same key and payload.
 */
export function createCashOutIntent() {
  let lockedSignature: string | undefined
  let key: string | undefined
  let busy = false

  return {
    acquire(payload: CreateCashOutInput): string {
      if (busy) {
        throw new ApiError(409, 'CASHOUT_BUSY', 'Đang xử lý yêu cầu rút tiền, vui lòng chờ.')
      }
      const signature = JSON.stringify(payload)
      if (lockedSignature !== undefined && lockedSignature !== signature) {
        throw new ApiError(
          400,
          'FUNDING_INTENT_CHANGED',
          'Không thể đổi số tiền hoặc đích nhận khi lệnh rút trước chưa rõ kết quả.'
        )
      }
      lockedSignature = signature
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
      lockedSignature = undefined
      key = undefined
    }
  }
}
