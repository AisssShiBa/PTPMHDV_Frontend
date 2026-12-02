import axios from 'axios'
import { ApiError, normalizeAxiosError, unwrap, type ApiResponse, type PinVerifyResponse } from '@finvault/api-client'
import { api } from '../../lib/api'
import { errorMessage } from '../../lib/errors'
import { parseBillLookup, parseUtilityOrder, type BillLookupDto, type UtilityOrderDto } from './utility.schema'

export async function lookupBill(provider: string, customerCode: string): Promise<BillLookupDto> {
  try {
    const response = await api.http.get<ApiResponse<unknown>>('/utilities/bills/lookup', { params: { provider, customerCode } })
    return parseBillLookup(unwrap(response.data))
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}

export async function createPhoneTopup(payload: { phone: string; amount: string }, idempotencyKey: string): Promise<UtilityOrderDto> {
  try {
    const response = await api.http.post<ApiResponse<unknown>>('/utilities/topup', payload, { headers: { 'Idempotency-Key': idempotencyKey } })
    return parseUtilityOrder(unwrap(response.data))
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}

export async function payBill(payload: { provider: string; customerCode: string; amount: string }, idempotencyKey: string): Promise<UtilityOrderDto> {
  try {
    const response = await api.http.post<ApiResponse<unknown>>('/utilities/bills/pay', payload, { headers: { 'Idempotency-Key': idempotencyKey } })
    return parseUtilityOrder(unwrap(response.data))
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}

export async function getUtilityOrder(orderId: string): Promise<UtilityOrderDto> {
  try {
    const response = await api.http.get<ApiResponse<unknown>>(`/utilities/orders/${encodeURIComponent(orderId)}`)
    return parseUtilityOrder(unwrap(response.data))
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}

export async function confirmUtilityPayment(input: {
  paymentId: string
  pin: string
  amount: string
}, deps: {
  verifyPin: (payload: { pin: string; paymentId: string; amount: string }) => Promise<PinVerifyResponse>
  confirmPayment: (paymentId: string, transactionToken: string) => Promise<unknown>
} = {
  verifyPin: (payload) => api.pin.verify(payload),
  confirmPayment: (paymentId, transactionToken) => api.payments.confirm(paymentId, transactionToken),
}): Promise<void> {
  if (!/^\d{6}$/.test(input.pin)) throw new Error('INVALID_PIN_FORMAT')
  if (!/^[1-9]\d*$/.test(input.amount)) throw new Error('INVALID_PAYMENT_AMOUNT')
  const verified = await deps.verifyPin({
    pin: input.pin,
    paymentId: input.paymentId,
    amount: input.amount,
  })
  await deps.confirmPayment(input.paymentId, verified.transactionToken)
}

export function describeUtilityError(error: unknown): string {
  if (error instanceof ApiError) return errorMessage(error)
  return errorMessage(error)
}
