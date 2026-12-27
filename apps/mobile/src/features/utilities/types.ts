export type KnownUtilityStatus = 'PENDING_PAYMENT' | 'PAID' | 'PROVIDER_PENDING' | 'SUCCESS' | 'FAILED' | 'REFUND_REQUESTED' | 'REFUNDED' | 'REFUND_FAILED'
export type UtilityStatus = KnownUtilityStatus | (string & {})
export type UtilitySnapshot = {
  orderId: string
  type: 'TELCO_TOPUP' | 'BILL_PAY'
  status: UtilityStatus
  amount: string
  discountAmount: string
  target: string
  providerCode: string | null
  providerRef: string | null
  paymentId: string | null
  failureReason: string | null
  createdAt: string
  updatedAt: string
  finalAmount?: string
  voucherCode?: string | null
}
export type UtilitiesView = 'phone' | 'bill' | 'travel' | 'result'

export type TravelKind = 'BUS' | 'TRAIN' | 'MOVIE'
export type SeatLayoutType = 'BUS_DOUBLE_DECKER' | 'TRAIN_COACH' | 'CINEMA_HALL'
export type TravelBookingStatus = 'PENDING_PAYMENT' | 'CONFIRMED' | 'FAILED' | 'EXPIRED' | 'REFUNDED'

export interface TravelRoute {
  routeCode: string
  kind: TravelKind
  seatLayout: SeatLayoutType
  operator: string
  from: string
  to: string
  departTime: string
  arriveTime: string
  seatOrClass: string
  price: string
}

export interface CreateTravelBookingPayload {
  kind: TravelKind
  routeCode: string
  departDate: string
  passengerName: string
  passengerPhone: string
  selectedSeats?: string[]
  seatOrClass?: string
  seatCount: number
  voucherCode?: string
}

export interface TravelBookingView {
  id: string
  paymentId: string | null
  bookingCode: string
  kind: TravelKind
  status: TravelBookingStatus
  operator: string
  routeCode: string
  from: string
  to: string
  departDate: string
  departTime: string
  arriveTime: string
  passengerName: string
  passengerPhone: string
  seatOrClass: string
  seatCount: number
  amount: string
  discountAmount: string
  finalAmount: string
  voucherCode: string | null
  failureReason: string | null
  bookedAt: string
  replayed?: boolean
}
