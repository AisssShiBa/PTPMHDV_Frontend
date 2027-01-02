import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  Bus,
  Calendar,
  CheckCircle2,
  Clock,
  Plane,
  QrCode,
  Ticket,
  User,
  Wallet
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { toast } from 'sonner'
import { api } from '@/lib/axios'
import { unwrap } from '@/lib/apiResponse'
import { formatVnd, isGreaterThanOrEqual } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PinModal, useAuthStore } from '@/features/auth'
import { useWalletMe, walletKeys } from '@/features/wallet'
import {
  BUS_ROUTES,
  BUS_SEATS,
  FLIGHT_CLASSES,
  FLIGHT_ROUTES,
  calculateTravelTotal,
  generateBookingCode,
  loadBookedTickets,
  saveBookedTicket,
  type BookedTicket,
  type TravelKind,
  type TravelRouteOption
} from './travelData'

interface CreatedPayment {
  id: string
  amount: string
}

export function TravelBookingWorkspace() {
  const queryClient = useQueryClient()
  const { user } = useAuthStore()
  const ownerId = user?.id ?? ''
  const wallet = useWalletMe()
  const balance = wallet.data?.availableBalance ?? '0'

  const [kind, setKind] = useState<TravelKind>('BUS')
  const [selectedRoute, setSelectedRoute] = useState<TravelRouteOption>(BUS_ROUTES[0])
  const [selectedSeats, setSelectedSeats] = useState<string[]>(['A1'])
  const [flightClassId, setFlightClassId] = useState<string>(FLIGHT_CLASSES[0].id)
  const [flightQty, setFlightQty] = useState<number>(1)
  const [departDate, setDepartDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [passengerName, setPassengerName] = useState(() =>
    [user?.lastName, user?.firstName].filter(Boolean).join(' ').trim() || user?.username || ''
  )
  const [passengerPhone, setPassengerPhone] = useState(() => user?.phone ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [pendingPayment, setPendingPayment] = useState<CreatedPayment | null>(null)
  const [activeTicket, setActiveTicket] = useState<BookedTicket | null>(null)
  const [bookedTickets, setBookedTickets] = useState<BookedTicket[]>(() => loadBookedTickets(ownerId))

  useEffect(() => {
    let active = true
    void api
      .get('/utilities/travel/bookings')
      .then((res) => {
        if (!active) return
        const rows = unwrap<BookedTicket[]>(res.data)
        if (Array.isArray(rows)) setBookedTickets(rows)
      })
      .catch(() => {
        // Fallback to local cache if backend is not yet migrated.
      })
    return () => {
      active = false
    }
  }, [ownerId])

  const routes = kind === 'BUS' ? BUS_ROUTES : FLIGHT_ROUTES
  const activeFlightClass = FLIGHT_CLASSES.find((c) => c.id === flightClassId) ?? FLIGHT_CLASSES[0]
  const ticketCount = kind === 'BUS' ? Math.max(1, selectedSeats.length) : flightQty
  const totalAmount = calculateTravelTotal(
    selectedRoute.price,
    ticketCount,
    kind === 'FLIGHT' ? activeFlightClass.extraPrice : 0
  )
  const seatOrClassLabel =
    kind === 'BUS'
      ? `Ghế ${selectedSeats.join(', ')} (${selectedRoute.seatOrClass})`
      : `${activeFlightClass.label} x${flightQty}`

  const toggleSeat = (seat: string) => {
    setSelectedSeats((prev) => {
      if (prev.includes(seat)) {
        return prev.length > 1 ? prev.filter((s) => s !== seat) : prev
      }
      return prev.length >= 4 ? prev : [...prev, seat]
    })
  }

  const switchKind = (nextKind: TravelKind) => {
    setKind(nextKind)
    setSelectedRoute(nextKind === 'BUS' ? BUS_ROUTES[0] : FLIGHT_ROUTES[0])
    setSelectedSeats(['A1'])
    setFlightClassId(FLIGHT_CLASSES[0].id)
    setFlightQty(1)
    setActiveTicket(null)
  }

  const handleBook = async () => {
    if (submitting) return
    if (!passengerName.trim()) {
      toast.error('Vui lòng nhập họ tên hành khách.')
      return
    }
    if (!/^0\d{9}$/.test(passengerPhone.trim())) {
      toast.error('Số điện thoại liên hệ phải gồm 10 chữ số, bắt đầu bằng số 0.')
      return
    }
    if (!isGreaterThanOrEqual(balance, totalAmount)) {
      toast.error('Số dư ví không đủ để thanh toán vé này.')
      return
    }

    setSubmitting(true)
    try {
      const idempotencyKey = crypto.randomUUID()
      const res = await api.post(
        '/payments/checkout',
        {
          amount: totalAmount,
          type: kind === 'BUS' ? 'BUS_TICKET' : 'BILL_PAYMENT',
          referenceId: `${selectedRoute.code}-${departDate}`,
          callbackTopic: 'travel.booking',
        },
        {
          headers: { 'Idempotency-Key': idempotencyKey },
        }
      )
      const payment = unwrap<{ id: string; amount: string }>(res.data)
      setPendingPayment({ id: payment.id, amount: payment.amount })
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Không thể tạo đơn đặt vé.')
    } finally {
      setSubmitting(false)
    }
  }

  const finalizeTicket = (paymentId: string) => {
    const ticket: BookedTicket = {
      id: paymentId,
      paymentId,
      bookingCode: generateBookingCode(kind),
      kind,
      operator: selectedRoute.operator,
      routeCode: selectedRoute.code,
      from: selectedRoute.from,
      to: selectedRoute.to,
      departDate,
      departTime: selectedRoute.departTime,
      arriveTime: selectedRoute.arriveTime,
      passengerName: passengerName.trim().toUpperCase(),
      passengerPhone: passengerPhone.trim(),
      seatOrClass: seatOrClassLabel,
      amount: totalAmount,
      bookedAt: new Date().toISOString(),
    }
    setBookedTickets(saveBookedTicket(ownerId, ticket))
    setActiveTicket(ticket)
    setPendingPayment(null)
    void api
      .post('/utilities/travel/bookings', ticket)
      .then((res) => {
        const saved = unwrap<BookedTicket>(res.data)
        setBookedTickets((prev) => [saved, ...prev.filter((t) => t.paymentId !== saved.paymentId)])
      })
      .catch(() => {
        // Keep local ticket if backend is not yet migrated.
      })
    void queryClient.invalidateQueries({ queryKey: walletKeys.me() })
    toast.success('Đặt vé & thanh toán thành công!')
  }

  const handlePinSuccess = async (transactionToken: string) => {
    const payment = pendingPayment
    if (!payment) return
    setSubmitting(true)
    try {
      await api.post(
        `/payments/${encodeURIComponent(payment.id)}/confirm`,
        {},
        {
          headers: { 'X-Transaction-Token': transactionToken },
        }
      )
      finalizeTicket(payment.id)
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Xác nhận thanh toán thất bại.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
            <Ticket className="h-4 w-4" />
            <span>Du lịch &amp; Di chuyển</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Đặt vé xe &amp; Vé máy bay
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Chọn chuyến đi và thanh toán trực tiếp bằng số dư ví FinVault
          </p>
        </div>

        <div className="flex items-center gap-3 self-start rounded-2xl border border-border bg-card px-4 py-2.5 shadow-sm sm:self-auto">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-muted-foreground">Số dư khả dụng</div>
            <div className="text-base font-bold text-foreground">{formatVnd(balance)}</div>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 border-b border-border pb-4">
        <Button
          type="button"
          onClick={() => switchKind('BUS')}
          className={`h-11 cursor-pointer gap-2 rounded-xl px-5 text-xs font-semibold sm:text-sm ${
            kind === 'BUS'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          <Bus className="h-4 w-4" />
          <span>Đặt vé xe khách</span>
        </Button>
        <Button
          type="button"
          onClick={() => switchKind('FLIGHT')}
          className={`h-11 cursor-pointer gap-2 rounded-xl px-5 text-xs font-semibold sm:text-sm ${
            kind === 'FLIGHT'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          <Plane className="h-4 w-4" />
          <span>Đặt vé máy bay</span>
        </Button>
      </div>

      {activeTicket ? (
        <Card className="mx-auto max-w-xl border-emerald-500/30 shadow-lg">
          <div className="h-2 w-full bg-emerald-500" />
          <CardContent className="space-y-5 p-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-foreground">Đặt vé thành công</h2>
              <p className="text-xs text-muted-foreground mt-1">
                Mã đặt chỗ: <strong className="font-mono text-primary">{activeTicket.bookingCode}</strong>
              </p>
            </div>

            <div className="mx-auto inline-flex rounded-2xl border border-border bg-white p-3">
              <QRCodeSVG
                value={JSON.stringify({
                  kind: 'TRAVEL_TICKET',
                  bookingCode: activeTicket.bookingCode,
                  paymentId: activeTicket.paymentId,
                  operator: activeTicket.operator,
                  route: `${activeTicket.from} → ${activeTicket.to}`,
                  departDate: activeTicket.departDate,
                })}
                size={140}
                marginSize={2}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              Mã QR dùng để xuất trình khi lên xe / làm thủ tục sân bay
            </p>

            <div className="space-y-2 rounded-xl border border-border bg-muted/20 p-4 text-left text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Hãng / Nhà xe</span>
                <span className="font-bold text-foreground">{activeTicket.operator}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Hành trình</span>
                <span className="font-semibold text-foreground">
                  {activeTicket.from} → {activeTicket.to}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Ngày &amp; giờ</span>
                <span className="font-semibold text-foreground">
                  {activeTicket.departDate} · {activeTicket.departTime} - {activeTicket.arriveTime}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Hành khách</span>
                <span className="font-semibold text-foreground">
                  {activeTicket.passengerName} ({activeTicket.passengerPhone})
                </span>
              </div>
              <div className="flex justify-between border-t border-border/60 pt-2">
                <span className="text-muted-foreground">Tổng thanh toán</span>
                <span className="text-sm font-bold text-primary">{formatVnd(activeTicket.amount)}</span>
              </div>
            </div>

            <Button type="button" className="w-full cursor-pointer" onClick={() => setActiveTicket(null)}>
              Đặt thêm vé khác
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <Card className="border-border shadow-sm">
              <CardHeader className="border-b border-border/60 pb-4">
                <CardTitle className="text-base sm:text-lg">
                  {kind === 'BUS' ? 'Chọn chuyến xe khách' : 'Chọn chuyến bay'}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-4">
                {routes.map((route) => {
                  const selected = selectedRoute.id === route.id
                  return (
                    <button
                      key={route.id}
                      type="button"
                      onClick={() => setSelectedRoute(route)}
                      className={`w-full cursor-pointer rounded-xl border-2 p-4 text-left transition-all ${
                        selected
                          ? 'border-primary bg-primary/5 shadow-xs'
                          : 'border-border bg-card hover:bg-muted/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-foreground">{route.operator}</span>
                            <Badge variant="outline" className="text-[10px] font-mono">
                              {route.code}
                            </Badge>
                          </div>
                          <p className="text-xs font-medium text-foreground flex items-center gap-1.5">
                            <span>{route.from}</span>
                            <ArrowRight className="h-3.5 w-3.5 text-primary" />
                            <span>{route.to}</span>
                          </p>
                          <p className="text-[11px] text-muted-foreground flex items-center gap-2">
                            <Clock className="h-3 w-3" />
                            <span>
                              {route.departTime} - {route.arriveTime} ({route.duration}) · {route.seatOrClass}
                            </span>
                          </p>
                        </div>
                        <span className="text-base font-extrabold text-primary shrink-0">
                          {formatVnd(route.price)}
                        </span>
                      </div>
                    </button>
                  )
                })}
              </CardContent>
            </Card>

            <Card className="border-border shadow-sm">
              <CardHeader className="border-b border-border/60 pb-4">
                <CardTitle className="text-base sm:text-lg">
                  {kind === 'BUS' ? 'Chọn ghế ngồi (tối đa 4 ghế)' : 'Chọn hạng vé & số lượng'}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                {kind === 'BUS' ? (
                  <div className="grid grid-cols-4 gap-2">
                    {BUS_SEATS.map((seat) => {
                      const active = selectedSeats.includes(seat)
                      return (
                        <button
                          key={seat}
                          type="button"
                          onClick={() => toggleSeat(seat)}
                          className={`cursor-pointer rounded-xl border-2 py-2.5 text-xs font-bold transition-all ${
                            active
                              ? 'border-primary bg-primary/10 text-primary'
                              : 'border-border bg-card text-foreground hover:bg-muted'
                          }`}
                        >
                          Ghế {seat}
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid gap-2 sm:grid-cols-3">
                      {FLIGHT_CLASSES.map((item) => {
                        const active = flightClassId === item.id
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setFlightClassId(item.id)}
                            className={`cursor-pointer rounded-xl border-2 p-3 text-left text-xs transition-all ${
                              active
                                ? 'border-primary bg-primary/10 text-primary'
                                : 'border-border bg-card text-foreground hover:bg-muted'
                            }`}
                          >
                            <p className="font-bold">{item.label}</p>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                              {item.extraPrice === 0 ? 'Giá tiêu chuẩn' : `+${formatVnd(String(item.extraPrice))}`}
                            </p>
                          </button>
                        )
                      })}
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-border p-3 text-xs">
                      <span className="font-semibold">Số lượng hành khách</span>
                      <div className="flex items-center gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={() => setFlightQty((q) => Math.max(1, q - 1))}>-</Button>
                        <span className="w-6 text-center font-bold">{flightQty}</span>
                        <Button type="button" variant="outline" size="sm" onClick={() => setFlightQty((q) => Math.min(4, q + 1))}>+</Button>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-border shadow-sm">
              <CardHeader className="border-b border-border/60 pb-4">
                <CardTitle className="text-base sm:text-lg flex items-center gap-2">
                  <User className="h-4 w-4 text-primary" />
                  <span>Thông tin hành khách</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 pt-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="travel-date" className="text-xs font-semibold">
                    Ngày khởi hành
                  </Label>
                  <div className="relative">
                    <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="travel-date"
                      type="date"
                      value={departDate}
                      onChange={(e) => setDepartDate(e.target.value)}
                      className="pl-9 h-11"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="travel-name" className="text-xs font-semibold">
                    Họ tên hành khách
                  </Label>
                  <Input
                    id="travel-name"
                    value={passengerName}
                    onChange={(e) => setPassengerName(e.target.value)}
                    placeholder="Nguyễn Văn An"
                    className="h-11"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="travel-phone" className="text-xs font-semibold">
                    Số điện thoại nhận vé
                  </Label>
                  <Input
                    id="travel-phone"
                    value={passengerPhone}
                    onChange={(e) => setPassengerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="0912345678"
                    inputMode="tel"
                    className="h-11"
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6 lg:col-span-5">
            <Card className="border-border shadow-sm">
              <CardHeader className="border-b border-border/60 pb-4">
                <CardTitle className="text-base sm:text-lg">Tóm tắt đặt vé</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-4 text-xs sm:text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Dịch vụ</span>
                  <span className="font-semibold text-foreground">{selectedRoute.operator}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Tuyến</span>
                  <span className="font-semibold text-foreground text-right">
                    {selectedRoute.from} → {selectedRoute.to}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Khởi hành</span>
                  <span className="font-semibold text-foreground">
                    {departDate} · {selectedRoute.departTime}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Chỗ / Hạng vé</span>
                  <span className="font-semibold text-foreground text-right">{seatOrClassLabel}</span>
                </div>
                <div className="flex justify-between gap-2 border-t border-border/60 pt-3">
                  <span className="font-semibold text-foreground">Tổng thanh toán</span>
                  <span className="text-xl font-extrabold text-primary">{formatVnd(totalAmount)}</span>
                </div>

                <Button
                  type="button"
                  size="lg"
                  disabled={submitting}
                  onClick={() => void handleBook()}
                  className="h-11 w-full cursor-pointer font-semibold"
                >
                  {submitting ? 'Đang tạo đơn…' : `Thanh toán ${formatVnd(totalAmount)}`}
                </Button>
              </CardContent>
            </Card>

            {bookedTickets.length > 0 && (
              <Card className="border-border shadow-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-bold flex items-center gap-2">
                    <QrCode className="h-4 w-4 text-primary" />
                    <span>Vé đã đặt gần đây</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {bookedTickets.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTicket(item)}
                      className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-border p-3 text-left text-xs hover:bg-muted/50"
                    >
                      <div>
                        <p className="font-bold text-foreground">
                          {item.bookingCode} · {item.operator}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {item.from} → {item.to} ({item.departDate})
                        </p>
                      </div>
                      <span className="font-bold text-primary">{formatVnd(item.amount)}</span>
                    </button>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {pendingPayment && (
        <PinModal
          open
          onOpenChange={(open) => {
            if (!open) setPendingPayment(null)
          }}
          title="Xác thực mã PIN đặt vé"
          description={`Xác nhận thanh toán ${formatVnd(pendingPayment.amount)} cho ${selectedRoute.operator}.`}
          paymentId={pendingPayment.id}
          amount={pendingPayment.amount}
          onSuccess={(token) => void handlePinSuccess(token)}
          onCancel={() => setPendingPayment(null)}
          qrApproval={{
            label: `${selectedRoute.operator}: ${selectedRoute.from} → ${selectedRoute.to}`,
            onRemoteSettled: (status) => {
              if (status === 'SUCCESS') {
                finalizeTicket(pendingPayment.id)
              } else {
                setPendingPayment(null)
              }
            },
          }}
        />
      )}
    </div>
  )
}

