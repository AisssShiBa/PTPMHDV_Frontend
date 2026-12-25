export type TravelKind = 'BUS' | 'FLIGHT'

export interface TravelRouteOption {
  id: string
  kind: TravelKind
  operator: string
  code: string
  from: string
  to: string
  departTime: string
  arriveTime: string
  duration: string
  seatOrClass: string
  price: string
}

export interface BookedTicket {
  id: string
  paymentId: string
  bookingCode: string
  kind: TravelKind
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
  amount: string
  bookedAt: string
}

export const BUS_ROUTES: TravelRouteOption[] = [
  {
    id: 'bus-futa-sg-dl',
    kind: 'BUS',
    operator: 'Phương Trang (FUTA)',
    code: 'FUTA-SGDL',
    from: 'TP. Hồ Chí Minh',
    to: 'Đà Lạt',
    departTime: '22:00',
    arriveTime: '05:30',
    duration: '7h30',
    seatOrClass: 'Giường nằm VIP 34 chỗ',
    price: '290000',
  },
  {
    id: 'bus-thanhbuoi-sg-ct',
    kind: 'BUS',
    operator: 'Thành Bưởi',
    code: 'TB-SGCT',
    from: 'TP. Hồ Chí Minh',
    to: 'Cần Thơ',
    departTime: '08:00',
    arriveTime: '11:30',
    duration: '3h30',
    seatOrClass: 'Ghế Limousine 16 chỗ',
    price: '180000',
  },
  {
    id: 'bus-kumho-sg-vt',
    kind: 'BUS',
    operator: 'Kumho Samco',
    code: 'KH-SGVT',
    from: 'TP. Hồ Chí Minh',
    to: 'Vũng Tàu',
    departTime: '09:30',
    arriveTime: '11:45',
    duration: '2h15',
    seatOrClass: 'Limousine 9 chỗ',
    price: '190000',
  },
  {
    id: 'bus-sao-hn-sp',
    kind: 'BUS',
    operator: 'Sao Việt',
    code: 'SV-HNSP',
    from: 'Hà Nội',
    to: 'Sa Pa',
    departTime: '07:00',
    arriveTime: '12:30',
    duration: '5h30',
    seatOrClass: 'Cabin đôi VIP',
    price: '420000',
  },
]

export const FLIGHT_ROUTES: TravelRouteOption[] = [
  {
    id: 'flt-vn-sgn-han',
    kind: 'FLIGHT',
    operator: 'Vietnam Airlines',
    code: 'VN-240',
    from: 'TP. Hồ Chí Minh (SGN)',
    to: 'Hà Nội (HAN)',
    departTime: '08:15',
    arriveTime: '10:25',
    duration: '2h10',
    seatOrClass: 'Phổ thông (Economy)',
    price: '1450000',
  },
  {
    id: 'flt-vj-sgn-dad',
    kind: 'FLIGHT',
    operator: 'Vietjet Air',
    code: 'VJ-624',
    from: 'TP. Hồ Chí Minh (SGN)',
    to: 'Đà Nẵng (DAD)',
    departTime: '13:40',
    arriveTime: '15:00',
    duration: '1h20',
    seatOrClass: 'Eco + 7kg xách tay',
    price: '890000',
  },
  {
    id: 'flt-qh-han-pqc',
    kind: 'FLIGHT',
    operator: 'Bamboo Airways',
    code: 'QH-1621',
    from: 'Hà Nội (HAN)',
    to: 'Phú Quốc (PQC)',
    departTime: '10:30',
    arriveTime: '12:45',
    duration: '2h15',
    seatOrClass: 'Economy Saver',
    price: '1320000',
  },
  {
    id: 'flt-vn-sgn-cxr',
    kind: 'FLIGHT',
    operator: 'Vietnam Airlines',
    code: 'VN-1344',
    from: 'TP. Hồ Chí Minh (SGN)',
    to: 'Nha Trang (CXR)',
    departTime: '16:10',
    arriveTime: '17:20',
    duration: '1h10',
    seatOrClass: 'Phổ thông (Economy)',
    price: '760000',
  },
]

const MAX_TICKETS = 8

function storageKey(ownerId: string): string {
  return `finvault:travel:tickets:${ownerId || 'guest'}`
}

export function loadBookedTickets(ownerId: string): BookedTicket[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return []
    const raw = window.localStorage.getItem(storageKey(ownerId))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as BookedTicket[]) : []
  } catch {
    return []
  }
}

export function saveBookedTicket(ownerId: string, ticket: BookedTicket): BookedTicket[] {
  const next = [ticket, ...loadBookedTickets(ownerId).filter((t) => t.id !== ticket.id)].slice(
    0,
    MAX_TICKETS
  )
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(storageKey(ownerId), JSON.stringify(next))
    }
  } catch {
    // Ignore storage quota errors.
  }
  return next
}

export const BUS_SEATS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'D1', 'D2'] as const

export const FLIGHT_CLASSES = [
  { id: 'ECONOMY', label: 'Phổ thông (Economy)', extraPrice: 0 },
  { id: 'BAGGAGE_20KG', label: 'Phổ thông + 20kg hành lý', extraPrice: 250000 },
  { id: 'BUSINESS', label: 'Thương gia (Business)', extraPrice: 900000 },
] as const

export function calculateTravelTotal(
  basePrice: string,
  quantity: number,
  extraPerTicket = 0
): string {
  const unit = Number(basePrice) + extraPerTicket
  return String(Math.max(1, quantity) * unit)
}

export function generateBookingCode(kind: TravelKind): string {
  const prefix = kind === 'BUS' ? 'FVX' : 'FVB'
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase()
  return `${prefix}${rand}`
}

