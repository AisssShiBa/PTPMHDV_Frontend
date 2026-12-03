import type { MerchantPaymentHandoff, MerchantQrVerifyResult } from './types'

export function buildMerchantPaymentHandoff(
  verified: MerchantQrVerifyResult,
  amount: string,
  note?: string
): MerchantPaymentHandoff {
  const trimmedNote = note?.trim()
  return {
    destinationUserId: verified.paymentDestination.destinationUserId,
    destinationOwnerType: verified.paymentDestination.destinationOwnerType,
    merchantId: verified.merchantId,
    outletId: verified.outletId,
    outletCode: verified.outletCode,
    outletName: verified.outletName,
    businessName: verified.businessName,
    amount,
    ...(trimmedNote ? { note: trimmedNote } : {})
  }
}

export function parseVndAmountString(raw: string): { ok: true; amount: string } | { ok: false; message: string } {
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) {
    return { ok: false, message: 'Số tiền phải là số nguyên VND hợp lệ.' }
  }
  const value = BigInt(trimmed)
  if (value <= 0n) {
    return { ok: false, message: 'Số tiền thanh toán phải lớn hơn 0 VND.' }
  }
  const normalized = value.toString()
  return { ok: true, amount: normalized }
}

export function formatVnd(amount: string): string {
  if (!/^\d+$/.test(amount)) return amount
  return amount.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' đ'
}

export function createIdempotencyKey(): string {
  const cryptoObj = globalThis.crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  const time = Date.now().toString(16)
  const rand = Math.random().toString(16).slice(2, 10)
  return `qr-${time}-${rand}`
}
