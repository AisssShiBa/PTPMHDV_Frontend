import { z } from 'zod'

export class ContractError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly field?: string
  ) {
    super(message)
    this.name = 'ContractError'
  }
}

const vndString = z.union([z.string().regex(/^\d+(?:\.00)?$/), z.number().int().nonnegative().transform(String)])

export const utilityOrderSchema = z.object({
  orderId: z.string().uuid(),
  type: z.enum(['TELCO_TOPUP', 'BILL_PAY']),
  status: z.string().min(1),
  amount: vndString,
  discountAmount: vndString,
  target: z.string().min(1),
  providerCode: z.string().nullable().optional(),
  providerRef: z.string().nullable().optional(),
  paymentId: z.string().uuid().nullable().optional(),
  failureReason: z.string().nullable().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  finalAmount: vndString.optional(),
  voucherCode: z.string().nullable().optional(),
})

export const travelRouteSchema = z.object({
  routeCode: z.string().min(1),
  kind: z.enum(['BUS', 'TRAIN', 'MOVIE']),
  seatLayout: z.enum(['BUS_DOUBLE_DECKER', 'TRAIN_COACH', 'CINEMA_HALL']),
  operator: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  departTime: z.string().min(1),
  arriveTime: z.string().min(1),
  seatOrClass: z.string().min(1),
  price: vndString,
})

export const travelBookingSchema = z.object({
  id: z.string().uuid(),
  paymentId: z.string().uuid().nullable().optional().transform((v) => v ?? null),
  bookingCode: z.string().min(1),
  kind: z.enum(['BUS', 'TRAIN', 'MOVIE']),
  status: z.enum(['PENDING_PAYMENT', 'CONFIRMED', 'FAILED', 'EXPIRED', 'REFUNDED']),
  operator: z.string().min(1),
  routeCode: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  departDate: z.string().min(1),
  departTime: z.string().min(1),
  arriveTime: z.string().min(1),
  passengerName: z.string().min(1),
  passengerPhone: z.string().min(1),
  seatOrClass: z.string().min(1),
  seatCount: z.number().int().positive(),
  amount: vndString,
  discountAmount: vndString,
  finalAmount: vndString,
  voucherCode: z.string().nullable().optional().transform((v) => v ?? null),
  failureReason: z.string().nullable().optional().transform((v) => v ?? null),
  bookedAt: z.string().min(1),
  replayed: z.boolean().optional(),
})

export type TravelRouteDto = z.infer<typeof travelRouteSchema>
export type TravelBookingDto = z.infer<typeof travelBookingSchema>

export function parseTravelRoutes(raw: unknown): TravelRouteDto[] {
  const parsed = z.array(travelRouteSchema).safeParse(raw)
  if (!parsed.success) throw new ContractError('INVALID_TRAVEL_ROUTES', 'Danh sách chuyến đi không hợp lệ.')
  return parsed.data
}

export function parseTravelBooking(raw: unknown): TravelBookingDto {
  const parsed = travelBookingSchema.safeParse(raw)
  if (!parsed.success) throw new ContractError('INVALID_TRAVEL_BOOKING', 'Phản hồi đơn đặt vé không hợp lệ.')
  return parsed.data
}

export function parseTravelBookings(raw: unknown): TravelBookingDto[] {
  const parsed = z.array(travelBookingSchema).safeParse(raw)
  if (!parsed.success) throw new ContractError('INVALID_TRAVEL_BOOKINGS', 'Danh sách vé đã đặt không hợp lệ.')
  return parsed.data
}

export const billLookupSchema = z.object({
  provider: z.string().min(1),
  customerCode: z.string().min(1),
  customerName: z.string(),
  amount: z.string().regex(/^\d+$/),
  period: z.string(),
  amountFormatted: z.string(),
})

export type UtilityOrderDto = z.infer<typeof utilityOrderSchema>
export type BillLookupDto = z.infer<typeof billLookupSchema>

export function parseUtilityOrder(raw: unknown): UtilityOrderDto {
  const parsed = utilityOrderSchema.safeParse(raw)
  if (!parsed.success) throw new ContractError('INVALID_UTILITY_ORDER', 'Phản hồi đơn tiện ích không đúng hợp đồng.')
  return parsed.data
}

export function parseBillLookup(raw: unknown): BillLookupDto {
  const parsed = billLookupSchema.safeParse(raw)
  if (!parsed.success) throw new ContractError('INVALID_BILL_LOOKUP', 'Phản hồi tra cứu hóa đơn không hợp lệ.')
  return parsed.data
}
