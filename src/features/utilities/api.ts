import api from '@/lib/axios'
import { unwrap, type ApiResponse } from '@/lib/apiResponse'
import type {
  BillLookup,
  BillPayPayload,
  CreateTravelBookingPayload,
  TopupPayload,
  TravelBookingView,
  TravelKind,
  TravelRoute,
  UtilityOrderView
} from './types'

const orderPath = (orderId: string) => `/utilities/orders/${encodeURIComponent(orderId)}`

export const utilitiesApi = {
  /** POST /api/utilities/topup — requires Idempotency-Key. */
  async topup(
    payload: TopupPayload,
    idempotencyKey: string,
    signal?: AbortSignal
  ): Promise<UtilityOrderView> {
    const res = await api.post<ApiResponse<UtilityOrderView>>('/utilities/topup', payload, {
      headers: { 'Idempotency-Key': idempotencyKey },
      signal
    })
    return unwrap(res.data)
  },

  /** GET /api/utilities/bills/lookup?provider=&customerCode= */
  async lookupBill(
    provider: string,
    customerCode: string,
    signal?: AbortSignal
  ): Promise<BillLookup> {
    const res = await api.get<ApiResponse<BillLookup>>('/utilities/bills/lookup', {
      params: { provider, customerCode },
      signal
    })
    return unwrap(res.data)
  },

  /** POST /api/utilities/bills/pay — requires Idempotency-Key. */
  async payBill(
    payload: BillPayPayload,
    idempotencyKey: string,
    signal?: AbortSignal
  ): Promise<UtilityOrderView> {
    const res = await api.post<ApiResponse<UtilityOrderView>>('/utilities/bills/pay', payload, {
      headers: { 'Idempotency-Key': idempotencyKey },
      signal
    })
    return unwrap(res.data)
  },

  /** GET /api/utilities/orders/:id — caller only, 404 for another user. */
  async getOrder(orderId: string, signal?: AbortSignal): Promise<UtilityOrderView> {
    const res = await api.get<ApiResponse<UtilityOrderView>>(orderPath(orderId), { signal })
    return unwrap(res.data)
  },

  /** GET /api/utilities/travel/routes */
  async getTravelRoutes(
    params: { kind?: TravelKind; from?: string; to?: string; departDate?: string },
    signal?: AbortSignal
  ): Promise<TravelRoute[]> {
    const res = await api.get<ApiResponse<TravelRoute[]>>('/utilities/travel/routes', {
      params,
      signal
    })
    return unwrap(res.data)
  },

  /** GET /api/utilities/travel/seats */
  async getTravelSeats(
    params: { kind: TravelKind; routeCode: string; departDate: string },
    signal?: AbortSignal
  ): Promise<{ occupiedSeats: string[] }> {
    const res = await api.get<ApiResponse<{ occupiedSeats: string[] }>>(
      '/utilities/travel/seats',
      { params, signal }
    )
    return unwrap(res.data)
  },

  /** POST /api/utilities/travel/bookings — requires Idempotency-Key. */
  async createTravelBooking(
    payload: CreateTravelBookingPayload,
    idempotencyKey: string,
    signal?: AbortSignal
  ): Promise<TravelBookingView> {
    const res = await api.post<ApiResponse<TravelBookingView>>(
      '/utilities/travel/bookings',
      payload,
      {
        headers: { 'Idempotency-Key': idempotencyKey },
        signal
      }
    )
    return unwrap(res.data)
  },

  /** GET /api/utilities/travel/bookings */
  async listTravelBookings(
    params?: { kind?: TravelKind; status?: string },
    signal?: AbortSignal
  ): Promise<TravelBookingView[]> {
    const res = await api.get<ApiResponse<TravelBookingView[]>>('/utilities/travel/bookings', {
      params,
      signal
    })
    return unwrap(res.data)
  },

  /** GET /api/utilities/travel/bookings/:id */
  async getTravelBooking(bookingId: string, signal?: AbortSignal): Promise<TravelBookingView> {
    const res = await api.get<ApiResponse<TravelBookingView>>(
      `/utilities/travel/bookings/${encodeURIComponent(bookingId)}`,
      { signal }
    )
    return unwrap(res.data)
  }
}
