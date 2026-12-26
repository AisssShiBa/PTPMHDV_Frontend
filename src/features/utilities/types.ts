export type UtilityOrderStatus =
  | 'PENDING_PAYMENT'
  | 'PAID'
  | 'PROVIDER_PENDING'
  | 'SUCCESS'
  | 'FAILED'
  | 'REFUND_REQUESTED'
  | 'REFUNDED'
  | 'REFUND_FAILED'

export type UtilityOrderType = 'TELCO_TOPUP' | 'BILL_PAY'

/** Exact `data` payload returned by utilities-service for every order endpoint. */
export interface UtilityOrderView {
  orderId: string
  type: UtilityOrderType
  status: UtilityOrderStatus
  amount: string
  discountAmount: string
  target: string
  providerCode: string | null
  providerRef: string | null
  paymentId: string | null
  failureReason: string | null
  createdAt: string
  updatedAt: string
  replayed?: boolean
  finalAmount?: string
  voucherCode?: string | null
}

export interface TopupPayload {
  phone: string
  amount: string
  voucherCode?: string
}

export interface BillPayPayload {
  provider: string
  customerCode: string
  amount: string
  voucherCode?: string
}

/** Exact `data` payload of GET /api/utilities/bills/lookup. */
export interface BillLookup {
  provider: string
  customerCode: string
  customerName: string
  amount: string
  period: string
  amountFormatted?: string
}

export interface BillLookupRequest {
  provider: string
  customerCode: string
}

export type CheckoutKind = 'TOPUP' | 'BILLS' | 'TRAVEL'

export type TravelKind = 'BUS' | 'TRAIN' | 'MOVIE'
export type SeatLayoutType = 'BUS_DOUBLE_DECKER' | 'TRAIN_COACH' | 'CINEMA_HALL'

export type TravelBookingStatus =
  | 'PENDING_PAYMENT'
  | 'CONFIRMED'
  | 'FAILED'
  | 'EXPIRED'
  | 'REFUNDED'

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

export interface CheckoutAttempt {
  kind: CheckoutKind
  intent: string
  key: string
  payload: TopupPayload | BillPayPayload | CreateTravelBookingPayload
}

export type UtilityNoticeKind = 'info' | 'error' | 'retry'

export type UtilityNoticeAction = 'CHECKOUT' | 'REAUTH' | 'RESUME_PAY'

export interface UtilityNotice {
  kind: UtilityNoticeKind
  text: string
  action?: UtilityNoticeAction
}
