import axios from 'axios'
import {
  ApiError,
  normalizeAxiosError,
  unwrap,
  type ApiResponse,
  type PaymentRecordResponse,
  type PinVerifyResponse,
} from '@finvault/api-client'
import { api } from '../../lib/api'
import { errorMessage } from '../../lib/errors'
import {
  parseBillLookup,
  parseTravelBooking,
  parseTravelBookings,
  parseTravelRoutes,
  parseUtilityOrder,
  type BillLookupDto,
  type TravelBookingDto,
  type TravelRouteDto,
  type UtilityOrderDto,
} from './utility.schema'
import type { CreateTravelBookingPayload, TravelKind } from './types'

export async function lookupBill(provider: string, customerCode: string): Promise<BillLookupDto> {
  try {
    const response = await api.http.get<ApiResponse<unknown>>('/utilities/bills/lookup', { params: { provider, customerCode } })
    return parseBillLookup(unwrap(response.data))
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}

export async function createPhoneTopup(
  payload: { phone: string; amount: string; voucherCode?: string },
  idempotencyKey: string
): Promise<UtilityOrderDto> {
  try {
    const response = await api.http.post<ApiResponse<unknown>>('/utilities/topup', payload, { headers: { 'Idempotency-Key': idempotencyKey } })
    return parseUtilityOrder(unwrap(response.data))
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}

export async function payBill(
  payload: { provider: string; customerCode: string; amount: string; voucherCode?: string },
  idempotencyKey: string
): Promise<UtilityOrderDto> {
  try {
    const response = await api.http.post<ApiResponse<unknown>>('/utilities/bills/pay', payload, { headers: { 'Idempotency-Key': idempotencyKey } })
    return parseUtilityOrder(unwrap(response.data))
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}

export async function getTravelRoutes(params: {
  kind?: TravelKind
  from?: string
  to?: string
  departDate?: string
}): Promise<TravelRouteDto[]> {
  try {
    const response = await api.http.get<ApiResponse<unknown>>('/utilities/travel/routes', { params })
    return parseTravelRoutes(unwrap(response.data))
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}

export async function getTravelSeats(params: {
  kind: TravelKind
  routeCode: string
  departDate: string
}): Promise<{ occupiedSeats: string[] }> {
  try {
    const response = await api.http.get<ApiResponse<{ occupiedSeats: string[] }>>('/utilities/travel/seats', { params })
    const data = unwrap(response.data)
    return { occupiedSeats: Array.isArray(data?.occupiedSeats) ? data.occupiedSeats : [] }
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}

export async function createTravelBooking(
  payload: CreateTravelBookingPayload,
  idempotencyKey: string
): Promise<TravelBookingDto> {
  try {
    const response = await api.http.post<ApiResponse<unknown>>('/utilities/travel/bookings', payload, {
      headers: { 'Idempotency-Key': idempotencyKey },
    })
    return parseTravelBooking(unwrap(response.data))
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}

export async function listTravelBookings(params?: { kind?: TravelKind; status?: string }): Promise<TravelBookingDto[]> {
  try {
    const response = await api.http.get<ApiResponse<unknown>>('/utilities/travel/bookings', { params })
    return parseTravelBookings(unwrap(response.data))
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}

export async function getTravelBooking(bookingId: string): Promise<TravelBookingDto> {
  try {
    const response = await api.http.get<ApiResponse<unknown>>(
      `/utilities/travel/bookings/${encodeURIComponent(bookingId)}`
    )
    return parseTravelBooking(unwrap(response.data))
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
  orderId: string
  paymentId: string
  pin: string
  amount: string
}, deps: {
  verifyPin: (payload: { pin: string; paymentId: string; amount: string }) => Promise<PinVerifyResponse>
  confirmPayment: (paymentId: string, transactionToken: string) => Promise<unknown>
  getPayment?: (paymentId: string) => Promise<Pick<PaymentRecordResponse, 'status'>>
  getOrder?: (orderId: string) => Promise<UtilityOrderDto>
} = {
  verifyPin: (payload) => api.pin.verify(payload),
  confirmPayment: (paymentId, transactionToken) => api.payments.confirm(paymentId, transactionToken),
}): Promise<UtilityPaymentReconciliation> {
  if (!/^\d{6}$/.test(input.pin)) throw new Error('INVALID_PIN_FORMAT')
  if (!/^(?:0|[1-9]\d*)$/.test(input.amount)) throw new Error('INVALID_PAYMENT_AMOUNT')
  const verified = await deps.verifyPin({
    pin: input.pin,
    paymentId: input.paymentId,
    amount: input.amount,
  })

  try {
    await deps.confirmPayment(input.paymentId, verified.transactionToken)
    return { status: 'resolved' }
  } catch (error: unknown) {
    if (!requiresUtilityReconciliation(error)) throw error
    return reconcileUtilityPayment(input, {
      getPayment: deps.getPayment ?? ((paymentId) => api.payments.getById(paymentId)),
      getOrder: deps.getOrder ?? getUtilityOrder,
    })
  }
}

export type UtilityPaymentReconciliation =
  | { status: 'resolved' }
  | { status: 'processing' }
  | { status: 'unknown'; error: unknown }

const terminalUtilityOrderStatuses = new Set(['SUCCESS', 'FAILED', 'REFUNDED', 'REFUND_FAILED'])
const processingUtilityOrderStatuses = new Set(['PENDING_PAYMENT', 'PAID', 'PROVIDER_PENDING', 'REFUND_REQUESTED'])

export async function reconcileUtilityPayment(
  input: { orderId: string; paymentId: string },
  deps: {
    getPayment: (paymentId: string) => Promise<Pick<PaymentRecordResponse, 'status'>>
    getOrder: (orderId: string) => Promise<UtilityOrderDto>
  } = {
    getPayment: (paymentId) => api.payments.getById(paymentId),
    getOrder: getUtilityOrder,
  },
): Promise<UtilityPaymentReconciliation> {
  const [paymentResult, orderResult] = await Promise.allSettled([
    Promise.resolve().then(() => deps.getPayment(input.paymentId)),
    Promise.resolve().then(() => deps.getOrder(input.orderId)),
  ])
  if (paymentResult.status === 'fulfilled' && paymentResult.value.status === 'SUCCESS') {
    return { status: 'resolved' }
  }
  if (orderResult.status === 'fulfilled' && terminalUtilityOrderStatuses.has(orderResult.value.status)) {
    return { status: 'resolved' }
  }
  if (paymentResult.status === 'rejected' || orderResult.status === 'rejected') {
    return {
      status: 'unknown',
      error: paymentResult.status === 'rejected' ? paymentResult.reason : orderResult.status === 'rejected' ? orderResult.reason : undefined,
    }
  }

  const payment = paymentResult.value
  const order = orderResult.value
  if (
    ['PENDING', 'PROCESSING', 'REFUNDING'].includes(payment.status) ||
    processingUtilityOrderStatuses.has(order.status)
  ) {
    return { status: 'processing' }
  }
  return { status: 'unknown', error: new Error('UNRECOGNIZED_UTILITY_PAYMENT_STATE') }
}

function requiresUtilityReconciliation(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false
  return error.isNetwork || error.isTimeout || error.status >= 500 ||
    ['PAYMENT_ALREADY_CONFIRMED', 'PAYMENT_NOT_PENDING', 'PAYMENT_PROCESSING', 'TXN_TOKEN_REUSED'].includes(error.code)
}

export function describeUtilityError(error: unknown): string {
  if (error instanceof ApiError) return errorMessage(error)
  return errorMessage(error)
}
