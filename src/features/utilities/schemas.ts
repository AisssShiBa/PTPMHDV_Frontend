import { z } from 'zod'
import {
  BILL_CUSTOMER_CODE_PATTERN,
  BILL_PROVIDER_PATTERN,
  PHONE_PATTERN,
  VALID_AMOUNTS
} from './constants'
import type {
  BillLookup,
  BillPayPayload,
  CreateTravelBookingPayload,
  TopupPayload
} from './types'

export function normalisePhone(value: string): string {
  const trimmed = value.trim()
  return trimmed.startsWith('+84') ? `0${trimmed.slice(3)}` : trimmed
}

/**
 * Mirrors utilities-service validation. `+84` is normalised to `0` before the
 * payload is sent, because the backend only stores the local form.
 */
export const phoneSchema = z
  .string()
  .trim()
  .regex(PHONE_PATTERN, 'Số điện thoại không hợp lệ.')
  .transform(normalisePhone)

export const topupAmountSchema = z
  .string()
  .refine(
    (value) => (VALID_AMOUNTS as readonly string[]).includes(value),
    'Mệnh giá nạp tiền không hợp lệ.'
  )

export const topupFormSchema = z.object({
  phone: phoneSchema,
  amount: topupAmountSchema
})

export const billLookupSchema = z.object({
  provider: z
    .string()
    .trim()
    .regex(BILL_PROVIDER_PATTERN, 'Mã nhà cung cấp không hợp lệ.'),
  customerCode: z
    .string()
    .trim()
    .regex(BILL_CUSTOMER_CODE_PATTERN, 'Mã khách hàng không hợp lệ.')
})

export const billPayAmountSchema = z
  .string()
  .refine(
    (value) => /^\d+$/.test(value) && BigInt(value) > 0n,
    'Số tiền hóa đơn không hợp lệ.'
  )

export const billPaySchema = billLookupSchema.extend({
  amount: billPayAmountSchema
})

/**
 * One "intent" is the exact content the user wants to submit. Keeping the
 * payload in the string means changing any money-relevant field changes the
 * idempotency key, while retrying the same content keeps it.
 */
export function topupIntent(payload: TopupPayload): string {
  const base = `TOPUP|${payload.phone}|${payload.amount}`
  return payload.voucherCode ? `${base}|voucher:${payload.voucherCode}` : base
}

export const travelBookingFormSchema = z.object({
  kind: z.enum(['BUS', 'TRAIN', 'MOVIE']),
  routeCode: z.string().trim().min(1, 'Vui lòng chọn chuyến đi hoặc suất chiếu.'),
  departDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày khởi hành/chiếu không hợp lệ.'),
  passengerName: z
    .string()
    .trim()
    .min(2, 'Họ tên người đặt phải có ít nhất 2 ký tự.')
    .max(120, 'Họ tên tối đa 120 ký tự.'),
  passengerPhone: phoneSchema,
  seatCount: z.number().int().min(1).max(4)
})

export function travelBookingIntent(payload: CreateTravelBookingPayload): string {
  const base = `TRAVEL|${payload.kind}|${payload.routeCode}|${payload.departDate}|${payload.passengerPhone}|${payload.seatCount}`
  return payload.voucherCode ? `${base}|voucher:${payload.voucherCode}` : base
}

export function billPayIntent(payload: BillPayPayload): string {
  const base = `BILL|${payload.provider}|${payload.customerCode}|${payload.amount}`
  return payload.voucherCode ? `${base}|voucher:${payload.voucherCode}` : base
}

/**
 * The amount is never typed for a bill: it must come from the lookup response.
 * This helper makes that invariant explicit and testable.
 */
export function buildBillPayPayload(bill: BillLookup, voucherCode?: string): BillPayPayload {
  return {
    provider: bill.provider,
    customerCode: bill.customerCode,
    amount: bill.amount,
    ...(voucherCode ? { voucherCode } : {})
  }
}
