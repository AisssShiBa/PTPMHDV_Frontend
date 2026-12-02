import axios from 'axios'
import { ApiError, normalizeAxiosError, unwrap, type ApiResponse } from '@finvault/api-client'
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

export function describeUtilityError(error: unknown): string {
  if (error instanceof ApiError) return errorMessage(error)
  return errorMessage(error)
}
