import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import {
  ArrowLeft,
  ArrowLeftRight,
  Bus,
  Calendar,
  CheckCircle2,
  Clock,
  Film,
  Search,
  Ticket,
  Train,
  X,
} from 'lucide-react-native'
import { Button } from '../../components/Button'
import { TextField } from '../../components/TextField'
import { api } from '../../lib/api'
import { formatVnd } from '../../lib/money'
import { tryCreateSecureUuid } from '../../lib/secureUuid'
import { featureStyles as s } from '../../theme/featureStyles'
import { colors, radii, sizes, spacing, typography } from '../../theme/tokens'
import { PinPad } from '../auth/PinPad'
import { VoucherPickerModal, type SelectedVoucherInfo } from '../voucher'
import type { VoucherPaymentType } from '../voucher/voucher.types'
import { syncWalletAfterOrder } from '../wallet/wallet.sync'
import { TravelSeatMap } from './TravelSeatMap'
import type { TravelBookingView, TravelKind, TravelRoute } from './types'
import {
  createTravelBooking,
  getTravelBooking,
  getTravelRoutes,
  getTravelSeats,
  listTravelBookings,
} from './utilities.adapter'
import { normalizeVndAmount } from './useUtilityOrder'
import { isValidVietnamesePhone, normalizeVietnamesePhone, utilityErrorMessage } from './utilities.presentation'

type BookingStep = 'route' | 'seats' | 'passenger' | 'payment' | 'success'

const WIZARD_STEPS: Array<{ key: Exclude<BookingStep, 'success'>; label: string }> = [
  { key: 'route', label: '1. Chuyến' },
  { key: 'seats', label: '2. Ghế' },
  { key: 'passenger', label: '3. Khách' },
  { key: 'payment', label: '4. Thanh toán' },
]

function todayVietnamDate(): string {
  const now = new Date(Date.now() + 7 * 60 * 60 * 1000)
  return now.toISOString().slice(0, 10)
}

function travelVoucherPaymentType(kind: TravelKind): VoucherPaymentType {
  if (kind === 'TRAIN') return 'TRAIN_TICKET'
  if (kind === 'MOVIE') return 'MOVIE_TICKET'
  return 'BUS_TICKET'
}

function travelKindLabel(kind: TravelKind): string {
  if (kind === 'TRAIN') return 'Vé tàu hỏa'
  if (kind === 'MOVIE') return 'Vé xem phim'
  return 'Vé xe buýt'
}

function seatStepTitle(kind: TravelKind): string {
  if (kind === 'BUS') return 'Chọn giường / ghế'
  if (kind === 'TRAIN') return 'Chọn toa & chỗ ngồi'
  return 'Chọn ghế rạp chiếu phim'
}

function bookingStatusLabel(status: TravelBookingView['status']): string {
  switch (status) {
    case 'CONFIRMED':
      return 'Đã xuất vé'
    case 'PENDING_PAYMENT':
      return 'Chờ thanh toán'
    case 'REFUNDED':
      return 'Đã hoàn tiền'
    case 'EXPIRED':
      return 'Hết hạn'
    case 'FAILED':
      return 'Thất bại'
  }
}

export function TravelBookingSection({
  ownerId,
  accountPhone,
  accountName,
  onOpenHome,
}: {
  ownerId: string
  accountPhone?: string
  accountName?: string
  onOpenHome?: () => void
}) {
  const [step, setStep] = useState<BookingStep>('route')
  const [kind, setKind] = useState<TravelKind>('BUS')
  const [fromFilter, setFromFilter] = useState('')
  const [toFilter, setToFilter] = useState('')
  const [departDate, setDepartDate] = useState(todayVietnamDate)
  const [routes, setRoutes] = useState<TravelRoute[]>([])
  const [routesLoading, setRoutesLoading] = useState(false)
  const [selectedRoute, setSelectedRoute] = useState<TravelRoute | null>(null)
  const [occupiedSeats, setOccupiedSeats] = useState<string[]>([])
  const [seatsLoading, setSeatsLoading] = useState(false)
  const [selectedSeats, setSelectedSeats] = useState<string[]>([])
  const [passengerName, setPassengerName] = useState(accountName?.trim() || '')
  const [passengerPhone, setPassengerPhone] = useState(accountPhone?.trim() || '')
  const [voucher, setVoucher] = useState<SelectedVoucherInfo | null>(null)
  const [voucherModalOpen, setVoucherModalOpen] = useState(false)
  const [pendingBooking, setPendingBooking] = useState<{ booking: TravelBookingView; paymentAmount: string } | null>(null)
  const [confirmedBooking, setConfirmedBooking] = useState<TravelBookingView | null>(null)
  const [myBookings, setMyBookings] = useState<TravelBookingView[]>([])
  const [bookingsLoading, setBookingsLoading] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const idempotencyKeyRef = useRef<string | null>(null)
  const mounted = useRef(true)

  useEffect(() => () => { mounted.current = false }, [])

  const loadRoutes = useCallback(async (targetKind: TravelKind, from: string, to: string, date: string) => {
    setRoutesLoading(true)
    setError('')
    try {
      const list = await getTravelRoutes({
        kind: targetKind,
        from: from.trim() || undefined,
        to: to.trim() || undefined,
        departDate: /^\d{4}-\d{2}-\d{2}$/.test(date.trim()) ? date.trim() : undefined,
      })
      if (mounted.current) {
        setRoutes(list)
      }
    } catch (caught) {
      if (mounted.current) setError(utilityErrorMessage(caught))
    } finally {
      if (mounted.current) setRoutesLoading(false)
    }
  }, [])

  const loadMyBookings = useCallback(async (targetKind: TravelKind) => {
    setBookingsLoading(true)
    try {
      const list = await listTravelBookings({ kind: targetKind })
      if (mounted.current) {
        setMyBookings(list.filter((item) => item.kind === targetKind))
      }
    } catch {
      // Non-blocking history list
    } finally {
      if (mounted.current) setBookingsLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => {
      void loadRoutes(kind, fromFilter, toFilter, departDate)
      void loadMyBookings(kind)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind])

  const selectRouteAndProceed = useCallback(async (route: TravelRoute) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(departDate.trim())) {
      setError('Ngày khởi hành phải theo định dạng YYYY-MM-DD.')
      return
    }
    setSelectedRoute(route)
    setSelectedSeats([])
    setVoucher(null)
    setPendingBooking(null)
    setConfirmedBooking(null)
    setError('')
    idempotencyKeyRef.current = null
    setStep('seats')
    setSeatsLoading(true)
    try {
      const res = await getTravelSeats({
        kind: route.kind,
        routeCode: route.routeCode,
        departDate: departDate.trim(),
      })
      if (mounted.current) setOccupiedSeats(res.occupiedSeats)
    } catch {
      if (mounted.current) setOccupiedSeats([])
    } finally {
      if (mounted.current) setSeatsLoading(false)
    }
  }, [departDate])

  const toggleSeat = useCallback((seatCode: string) => {
    setSelectedSeats((prev) =>
      prev.includes(seatCode)
        ? prev.filter((item) => item !== seatCode)
        : prev.length < 4
          ? [...prev, seatCode]
          : prev
    )
    setVoucher(null)
    idempotencyKeyRef.current = null
    setError('')
  }, [])

  const baseAmount =
    selectedRoute && selectedSeats.length > 0
      ? (BigInt(selectedRoute.price.replace(/\.00$/, '')) * BigInt(selectedSeats.length)).toString()
      : '0'

  const effectiveAmount = voucher?.preview.finalAmount
    ? normalizeVndAmount(voucher.preview.finalAmount)
    : baseAmount

  const goToPassengerStep = () => {
    if (selectedSeats.length === 0) {
      setError('Vui lòng chọn ít nhất 1 ghế trước khi tiếp tục.')
      return
    }
    setError('')
    setStep('passenger')
  }

  const goToPaymentStep = () => {
    if (passengerName.trim().length < 2) {
      setError('Vui lòng nhập họ tên hành khách (tối thiểu 2 ký tự).')
      return
    }
    if (!normalizeVietnamesePhone(passengerPhone)) {
      setError(utilityErrorMessage({ code: 'INVALID_PHONE' }))
      return
    }
    setError('')
    setStep('payment')
  }

  const resetForNewBooking = () => {
    setSelectedRoute(null)
    setSelectedSeats([])
    setVoucher(null)
    setPendingBooking(null)
    setConfirmedBooking(null)
    setError('')
    idempotencyKeyRef.current = null
    setStep('route')
    void loadMyBookings(kind)
  }

  const handleCreateBooking = useCallback(async () => {
    if (busy || !selectedRoute) return
    if (pendingBooking) {
      setError('')
      setPinOpen(true)
      return
    }
    const normalizedPhone = normalizeVietnamesePhone(passengerPhone)
    if (!normalizedPhone) {
      setError(utilityErrorMessage({ code: 'INVALID_PHONE' }))
      return
    }

    setBusy(true)
    setError('')
    try {
      const key = idempotencyKeyRef.current ?? tryCreateSecureUuid()
      if (!key) throw new Error('MISSING_CSPRNG_UUID')
      idempotencyKeyRef.current = key

      const booking = await createTravelBooking(
        {
          kind: selectedRoute.kind,
          routeCode: selectedRoute.routeCode,
          departDate: departDate.trim(),
          passengerName: passengerName.trim(),
          passengerPhone: normalizedPhone,
          selectedSeats,
          seatOrClass: selectedRoute.seatOrClass,
          seatCount: selectedSeats.length,
          ...(voucher?.code ? { voucherCode: voucher.code } : {}),
        },
        key
      )
      if (!booking.paymentId) throw new Error('PAYMENT_ID_REQUIRED')
      const payment = await api.payments.getById(booking.paymentId)
      const paymentAmount = normalizeVndAmount(payment.amount)
      if (!paymentAmount) throw new Error('INVALID_PAYMENT_AMOUNT')
      if (!mounted.current) return
      setPendingBooking({ booking, paymentAmount })
      setPinOpen(true)
    } catch (caught) {
      if (mounted.current) setError(utilityErrorMessage(caught))
    } finally {
      if (mounted.current) setBusy(false)
    }
  }, [busy, departDate, passengerName, passengerPhone, pendingBooking, selectedRoute, selectedSeats, voucher])

  const handleConfirmPin = useCallback(async (submittedPin: string) => {
    if (busy || !pendingBooking?.booking.paymentId) return
    setBusy(true)
    setError('')
    try {
      const verified = await api.pin.verify({
        pin: submittedPin,
        paymentId: pendingBooking.booking.paymentId,
        amount: pendingBooking.paymentAmount,
      })
      await api.payments.confirm(pendingBooking.booking.paymentId, verified.transactionToken)
      const updated = await getTravelBooking(pendingBooking.booking.id)
      void syncWalletAfterOrder(ownerId, { reason: 'utility', scope: 'wallet-and-ledger' })
      if (!mounted.current) return
      setPinOpen(false)
      setPendingBooking(null)
      setConfirmedBooking(updated)
      setStep('success')
      idempotencyKeyRef.current = null
      void loadMyBookings(kind)
    } catch (caught) {
      if (mounted.current) setError(utilityErrorMessage(caught))
    } finally {
      if (mounted.current) setBusy(false)
    }
  }, [busy, kind, loadMyBookings, ownerId, pendingBooking])

  const isMovie = kind === 'MOVIE'
  const currentStepIndex = WIZARD_STEPS.findIndex((item) => item.key === step)

  return (
    <View style={styles.container}>
      {step !== 'success' ? (
        <View style={styles.stepper}>
          {WIZARD_STEPS.map((item, idx) => {
            const active = item.key === step
            const done = currentStepIndex > idx
            return (
              <View
                key={item.key}
                style={[styles.stepPill, active && styles.stepPillActive, done && styles.stepPillDone]}
              >
                <Text style={active ? styles.stepTextActive : done ? styles.stepTextDone : styles.stepText}>
                  {item.label}
                </Text>
              </View>
            )
          })}
        </View>
      ) : null}

      {/* STEP 1: CHỌN CHUYẾN */}
      {step === 'route' ? (
        <>
          <View style={styles.card}>
            <View style={s.row}>
              <Text style={styles.sectionTitle}>Chọn chuyến đi</Text>
              <Text style={s.badge}>Mô phỏng</Text>
            </View>

            <View style={styles.kindRow}>
              {([
                { value: 'BUS', label: 'Xe buýt', icon: Bus },
                { value: 'TRAIN', label: 'Tàu hỏa', icon: Train },
                { value: 'MOVIE', label: 'Xem phim', icon: Film },
              ] as const).map((item) => {
                const active = kind === item.value
                const Icon = item.icon
                return (
                  <Pressable
                    key={item.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    disabled={busy}
                    onPress={() => {
                      setKind(item.value)
                      setFromFilter('')
                      setToFilter('')
                      setSelectedRoute(null)
                      setSelectedSeats([])
                      setVoucher(null)
                      setMyBookings([])
                      setError('')
                    }}
                    style={[styles.kindBtn, active && styles.kindBtnActive]}
                  >
                    <Icon size={16} color={active ? colors.primary : colors.textMuted} />
                    <Text style={active ? styles.kindTextActive : styles.kindText}>{item.label}</Text>
                  </Pressable>
                )
              })}
            </View>

            {!isMovie ? (
              <View style={styles.filterRow}>
                <TextInput
                  value={fromFilter}
                  onChangeText={setFromFilter}
                  placeholder="Điểm đi (VD: TP.HCM)"
                  style={styles.filterInput}
                  editable={!busy}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Đảo điểm đi và điểm đến"
                  onPress={() => {
                    const prevFrom = fromFilter
                    setFromFilter(toFilter)
                    setToFilter(prevFrom)
                  }}
                  style={styles.swapBtn}
                >
                  <ArrowLeftRight size={16} color={colors.primary} />
                </Pressable>
                <TextInput
                  value={toFilter}
                  onChangeText={setToFilter}
                  placeholder="Điểm đến (VD: Đà Lạt)"
                  style={styles.filterInput}
                  editable={!busy}
                />
              </View>
            ) : null}

            <View style={styles.dateRow}>
              <View style={styles.dateInputWrap}>
                <Calendar size={16} color={colors.textMuted} />
                <TextInput
                  value={departDate}
                  onChangeText={(v) => { setDepartDate(v); setError('') }}
                  placeholder="YYYY-MM-DD"
                  style={styles.dateInput}
                  editable={!busy}
                />
              </View>
              <Button
                label="Tìm chuyến"
                variant="secondary"
                loading={routesLoading}
                onPress={() => void loadRoutes(kind, fromFilter, toFilter, departDate)}
              />
            </View>

            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

            {routesLoading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.caption}>Đang tìm chuyến phù hợp…</Text>
              </View>
            ) : routes.length === 0 ? (
              <Text style={styles.caption}>Không tìm thấy chuyến nào khớp bộ lọc.</Text>
            ) : (
              <View style={styles.routeList}>
                {routes.map((route) => (
                  <Pressable
                    key={route.routeCode}
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => void selectRouteAndProceed(route)}
                    style={styles.routeCard}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={styles.routeOperator}>{route.operator}</Text>
                      <Text style={styles.routePrice}>{formatVnd(route.price.replace(/\.00$/, ''))}</Text>
                    </View>
                    <Text style={styles.routePath}>{route.from} → {route.to}</Text>
                    <View style={styles.rowBetween}>
                      <View style={styles.timeWrap}>
                        <Clock size={13} color={colors.textMuted} />
                        <Text style={styles.caption}>{route.departTime} – {route.arriveTime}</Text>
                      </View>
                      <Text style={styles.selectRouteHint}>Chọn ghế →</Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>{travelKindLabel(kind)} của tôi ({myBookings.length})</Text>
              <Pressable accessibilityRole="button" onPress={() => void loadMyBookings(kind)}>
                <Search size={16} color={colors.primary} />
              </Pressable>
            </View>
            {bookingsLoading ? (
              <ActivityIndicator color={colors.primary} />
            ) : myBookings.length === 0 ? (
              <Text style={styles.caption}>Bạn chưa đặt {travelKindLabel(kind).toLowerCase()} nào.</Text>
            ) : (
              myBookings.slice(0, 6).map((item) => (
                <View key={item.id} style={styles.ticketItem}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.routeOperator}>{item.bookingCode} · {travelKindLabel(item.kind)}</Text>
                    <Text style={styles.ticketStatus}>{bookingStatusLabel(item.status)}</Text>
                  </View>
                  <Text style={styles.caption}>{item.operator} · {item.from} → {item.to}</Text>
                  <Text style={styles.caption}>Ngày {item.departDate} ({item.departTime}) · {item.seatOrClass}</Text>
                  <Text style={styles.summaryVal}>
                    {formatVnd(item.finalAmount.replace(/\.00$/, ''))}
                    {item.voucherCode ? ` · Mã ${item.voucherCode}` : ''}
                  </Text>
                </View>
              ))
            )}
          </View>
        </>
      ) : null}

      {/* STEP 2: CHỌN GIƯỜNG / GHẾ */}
      {step === 'seats' && selectedRoute ? (
        <View style={styles.card}>
          <Pressable
            accessibilityRole="button"
            onPress={() => { setStep('route'); setError('') }}
            style={styles.backLink}
          >
            <ArrowLeft size={16} color={colors.primary} />
            <Text style={styles.backLinkText}>Quay lại chọn chuyến</Text>
          </Pressable>

          <Text style={styles.sectionTitle}>{seatStepTitle(selectedRoute.kind)}</Text>

          <View style={styles.tripBanner}>
            <Text style={styles.routeOperator}>{selectedRoute.operator}</Text>
            <Text style={styles.caption}>
              {selectedRoute.from} → {selectedRoute.to} · {departDate} ({selectedRoute.departTime} – {selectedRoute.arriveTime})
            </Text>
            <Text style={styles.routePrice}>{formatVnd(selectedRoute.price.replace(/\.00$/, ''))} / ghế</Text>
          </View>

          <TravelSeatMap
            kind={selectedRoute.kind}
            seatLayout={selectedRoute.seatLayout}
            occupiedSeats={occupiedSeats}
            selectedSeats={selectedSeats}
            loading={seatsLoading}
            disabled={busy}
            onToggleSeat={toggleSeat}
          />

          <View style={styles.summaryBox}>
            <View style={styles.rowBetween}>
              <Text style={styles.caption}>Ghế đã chọn ({selectedSeats.length})</Text>
              <Text style={styles.summaryVal}>{selectedSeats.length > 0 ? selectedSeats.join(', ') : 'Chưa chọn'}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.caption}>Tạm tính</Text>
              <Text style={styles.totalVal}>{formatVnd(baseAmount)}</Text>
            </View>
          </View>

          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

          <Button
            label="Tiếp tục: Thông tin khách hàng"
            disabled={selectedSeats.length === 0 || seatsLoading}
            onPress={goToPassengerStep}
          />
        </View>
      ) : null}

      {/* STEP 3: THÔNG TIN KHÁCH HÀNG */}
      {step === 'passenger' && selectedRoute ? (
        <View style={styles.card}>
          <Pressable
            accessibilityRole="button"
            onPress={() => { setStep('seats'); setError('') }}
            style={styles.backLink}
          >
            <ArrowLeft size={16} color={colors.primary} />
            <Text style={styles.backLinkText}>Quay lại chọn giường / ghế</Text>
          </Pressable>

          <Text style={styles.sectionTitle}>Thông tin khách hàng</Text>

          <View style={styles.tripBanner}>
            <Text style={styles.routeOperator}>{selectedRoute.operator} · {selectedRoute.from} → {selectedRoute.to}</Text>
            <Text style={styles.caption}>
              Ngày {departDate} ({selectedRoute.departTime}) · Ghế: {selectedSeats.join(', ')}
            </Text>
          </View>

          <TextField
            label="Họ tên hành khách"
            value={passengerName}
            onChangeText={(v) => { setPassengerName(v); setError('') }}
            placeholder="Nguyễn Văn A"
            disabled={busy}
          />
          <TextField
            label="Số điện thoại nhận vé"
            value={passengerPhone}
            onChangeText={(v) => { setPassengerPhone(v); setError('') }}
            placeholder="09xxxxxxxx"
            keyboardType="phone-pad"
            disabled={busy}
            error={passengerPhone.length > 0 && !isValidVietnamesePhone(passengerPhone) ? 'Số điện thoại không hợp lệ.' : undefined}
          />

          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

          <Button
            label="Tiếp tục: Thanh toán"
            disabled={passengerName.trim().length < 2 || !normalizeVietnamesePhone(passengerPhone)}
            onPress={goToPaymentStep}
          />
        </View>
      ) : null}

      {/* STEP 4: THANH TOÁN */}
      {step === 'payment' && selectedRoute ? (
        <View style={styles.card}>
          <Pressable
            accessibilityRole="button"
            disabled={busy || Boolean(pendingBooking)}
            onPress={() => { setStep('passenger'); setError('') }}
            style={styles.backLink}
          >
            <ArrowLeft size={16} color={colors.primary} />
            <Text style={styles.backLinkText}>Quay lại thông tin khách hàng</Text>
          </Pressable>

          <Text style={styles.sectionTitle}>Xác nhận &amp; Thanh toán</Text>

          <View style={styles.summaryBox}>
            <View style={styles.rowBetween}>
              <Text style={styles.caption}>Dịch vụ</Text>
              <Text style={styles.summaryVal}>{travelKindLabel(selectedRoute.kind)}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.caption}>Nhà cung cấp</Text>
              <Text style={styles.summaryVal}>{selectedRoute.operator}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.caption}>Tuyến / Suất</Text>
              <Text style={styles.summaryVal}>{selectedRoute.from} → {selectedRoute.to}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.caption}>Khởi hành</Text>
              <Text style={styles.summaryVal}>{departDate} · {selectedRoute.departTime}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.caption}>Ghế ({selectedSeats.length})</Text>
              <Text style={styles.summaryVal}>{selectedSeats.join(', ')}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.caption}>Hành khách</Text>
              <Text style={styles.summaryVal}>{passengerName.trim()}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.caption}>Số điện thoại</Text>
              <Text style={styles.summaryVal}>{normalizeVietnamesePhone(passengerPhone) || passengerPhone}</Text>
            </View>
          </View>

          {!pendingBooking ? (
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => setVoucherModalOpen(true)}
              style={styles.voucherRow}
            >
              <View style={styles.voucherLeft}>
                <Ticket size={18} color={colors.primary} />
                <View>
                  <Text style={styles.voucherLabel}>
                    {voucher ? `Đã áp dụng mã ${voucher.code}` : 'Chọn mã ưu đãi / Voucher'}
                  </Text>
                  <Text style={styles.caption}>
                    {voucher
                      ? `Giảm ${formatVnd(voucher.preview.discountAmount.replace(/\.00$/, ''))}`
                      : 'Nhấn để chọn voucher giảm giá'}
                  </Text>
                </View>
              </View>
              <Text style={styles.voucherAction}>{voucher ? 'Đổi' : 'Chọn'}</Text>
            </Pressable>
          ) : null}

          <View style={styles.summaryBox}>
            <View style={styles.rowBetween}>
              <Text style={styles.caption}>Tạm tính</Text>
              <Text style={styles.summaryVal}>{formatVnd(baseAmount)}</Text>
            </View>
            {voucher ? (
              <View style={styles.rowBetween}>
                <Text style={styles.caption}>Giảm giá ({voucher.code})</Text>
                <Text style={styles.discountVal}>-{formatVnd(voucher.preview.discountAmount.replace(/\.00$/, ''))}</Text>
              </View>
            ) : null}
            <View style={styles.divider} />
            <View style={styles.rowBetween}>
              <Text style={styles.summaryVal}>Tổng thanh toán</Text>
              <Text style={styles.totalVal}>
                {formatVnd(pendingBooking ? pendingBooking.paymentAmount : effectiveAmount)}
              </Text>
            </View>
          </View>

          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

          <Button
            label={`Thanh toán ${formatVnd(pendingBooking ? pendingBooking.paymentAmount : effectiveAmount)} và nhập PIN`}
            loading={busy}
            loadingLabel="Đang tạo đơn đặt vé…"
            disabled={busy}
            onPress={() => void handleCreateBooking()}
          />
        </View>
      ) : null}

      {/* STEP 5: THANH TOÁN THÀNH CÔNG */}
      {step === 'success' && confirmedBooking ? (
        <View style={styles.card}>
          <View style={styles.successHero}>
            <CheckCircle2 size={48} color={colors.success} />
            <Text style={styles.successHeroTitle}>Thanh toán thành công!</Text>
            <Text style={styles.caption}>Vé điện tử của bạn đã được xác nhận</Text>
            <View style={styles.bookingCodeBox}>
              <Text style={styles.caption}>Mã đặt chỗ</Text>
              <Text selectable style={styles.bookingCodeText}>{confirmedBooking.bookingCode}</Text>
            </View>
          </View>

          <View style={styles.summaryBox}>
            <View style={styles.rowBetween}>
              <Text style={styles.caption}>Loại vé</Text>
              <Text style={styles.summaryVal}>{travelKindLabel(confirmedBooking.kind)}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.caption}>Nhà cung cấp</Text>
              <Text style={styles.summaryVal}>{confirmedBooking.operator}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.caption}>Tuyến / Suất</Text>
              <Text style={styles.summaryVal}>{confirmedBooking.from} → {confirmedBooking.to}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.caption}>Khởi hành</Text>
              <Text style={styles.summaryVal}>{confirmedBooking.departDate} · {confirmedBooking.departTime}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.caption}>Ghế / Hạng</Text>
              <Text style={styles.summaryVal}>{confirmedBooking.seatOrClass}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.caption}>Hành khách</Text>
              <Text style={styles.summaryVal}>{confirmedBooking.passengerName}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.caption}>Số điện thoại</Text>
              <Text style={styles.summaryVal}>{confirmedBooking.passengerPhone}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.rowBetween}>
              <Text style={styles.caption}>Giá gốc</Text>
              <Text style={styles.summaryVal}>{formatVnd(confirmedBooking.amount.replace(/\.00$/, ''))}</Text>
            </View>
            {confirmedBooking.voucherCode ? (
              <View style={styles.rowBetween}>
                <Text style={styles.caption}>Mã ưu đãi ({confirmedBooking.voucherCode})</Text>
                <Text style={styles.discountVal}>-{formatVnd(confirmedBooking.discountAmount.replace(/\.00$/, ''))}</Text>
              </View>
            ) : null}
            <View style={styles.rowBetween}>
              <Text style={styles.summaryVal}>Số tiền thực trả</Text>
              <Text style={styles.totalVal}>{formatVnd(confirmedBooking.finalAmount.replace(/\.00$/, ''))}</Text>
            </View>
          </View>

          <View style={styles.successActions}>
            <Button label="Đặt vé khác / Xem vé của tôi" onPress={resetForNewBooking} />
            {onOpenHome ? <Button label="Về trang chủ" variant="secondary" onPress={onOpenHome} /> : null}
          </View>
        </View>
      ) : null}

      <VoucherPickerModal
        visible={voucherModalOpen}
        paymentType={travelVoucherPaymentType(kind)}
        amount={baseAmount}
        selectedCode={voucher?.code ?? null}
        onSelect={setVoucher}
        onClear={() => setVoucher(null)}
        onClose={() => setVoucherModalOpen(false)}
      />

      <Modal
        visible={pinOpen && Boolean(pendingBooking)}
        transparent
        animationType="slide"
        onRequestClose={() => { if (!busy) setPinOpen(false) }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.pinSheet}>
            <View style={styles.pinHandle} />
            <View style={s.row}>
              <View style={s.grow}>
                <Text style={s.section}>Xác thực mã PIN</Text>
                <Text style={s.caption}>Thanh toán đặt vé FinVault</Text>
              </View>
              {!busy ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Hủy" onPress={() => setPinOpen(false)} style={styles.pinClose}>
                  <X size={18} color={colors.text} />
                </Pressable>
              ) : null}
            </View>
            {pendingBooking ? (
              <View style={styles.summaryBox}>
                <View style={styles.rowBetween}>
                  <Text style={styles.caption}>Mã đặt chỗ</Text>
                  <Text style={styles.summaryVal}>{pendingBooking.booking.bookingCode}</Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.caption}>Số tiền thanh toán</Text>
                  <Text style={styles.totalVal}>{formatVnd(pendingBooking.paymentAmount)}</Text>
                </View>
              </View>
            ) : null}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            <PinPad
              layout="sheet"
              mode="live"
              busy={busy}
              disabled={busy}
              label="Xác nhận PIN"
              onContinue={(submittedPin) => void handleConfirmPin(submittedPin)}
            />
          </View>
        </View>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  stepper: { flexDirection: 'row', gap: 6 },
  stepPill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    paddingHorizontal: 4,
    borderRadius: radii.small,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  stepPillActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  stepPillDone: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  stepText: { fontSize: 11, fontWeight: '600', color: colors.textMuted },
  stepTextActive: { fontSize: 11, fontWeight: '700', color: colors.primaryForeground },
  stepTextDone: { fontSize: 11, fontWeight: '700', color: colors.primary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.lg,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  backLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  backLinkText: { ...typography.caption, fontWeight: '600', color: colors.primary },
  tripBanner: {
    borderRadius: radii.control,
    backgroundColor: colors.primarySoft,
    padding: spacing.md,
    gap: 3,
  },
  sectionTitle: { ...typography.sectionTitle, color: colors.text },
  kindRow: { flexDirection: 'row', gap: spacing.xs },
  kindBtn: {
    flex: 1,
    minHeight: sizes.minimumTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  kindBtnActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  kindText: { ...typography.caption, fontWeight: '600', color: colors.textMuted },
  kindTextActive: { ...typography.caption, fontWeight: '700', color: colors.primary },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  filterInput: {
    flex: 1,
    minHeight: sizes.inputMinHeight,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radii.control,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.background,
    ...typography.body,
    color: colors.text,
  },
  swapBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dateInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: sizes.inputMinHeight,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radii.control,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.background,
  },
  dateInput: { flex: 1, ...typography.body, color: colors.text },
  centerBox: { alignItems: 'center', paddingVertical: spacing.md, gap: spacing.xs },
  routeList: { gap: spacing.sm },
  routeCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.control,
    backgroundColor: colors.background,
    padding: spacing.md,
    gap: 4,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  routeOperator: { ...typography.label, color: colors.text, flexShrink: 1 },
  routePrice: { ...typography.label, color: colors.primary },
  routePath: { ...typography.body, color: colors.text },
  selectRouteHint: { ...typography.caption, fontWeight: '700', color: colors.primary },
  timeWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  voucherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: colors.primary,
    borderStyle: 'dashed',
    borderRadius: radii.control,
    backgroundColor: colors.primarySoft,
    padding: spacing.md,
  },
  voucherLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 },
  voucherLabel: { ...typography.label, color: colors.primary },
  voucherAction: { ...typography.label, color: colors.primary },
  summaryBox: {
    borderRadius: radii.control,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 4 },
  summaryVal: { ...typography.label, color: colors.text, textAlign: 'right', flexShrink: 1 },
  discountVal: { ...typography.label, color: colors.success },
  totalVal: { ...typography.sectionTitle, color: colors.primary },
  successHero: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.sm },
  successHeroTitle: { ...typography.screenTitle, color: colors.success },
  bookingCodeBox: {
    marginTop: spacing.xs,
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radii.control,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  bookingCodeText: { ...typography.sectionTitle, color: colors.primary, letterSpacing: 1 },
  successActions: { gap: spacing.sm },
  ticketItem: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.control,
    backgroundColor: colors.background,
    padding: spacing.md,
    gap: 3,
  },
  ticketStatus: { ...typography.caption, fontWeight: '700', color: colors.primary },
  caption: { ...typography.caption, color: colors.textMuted },
  error: { ...typography.body, color: colors.error },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  pinSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  pinHandle: { width: 40, height: 4, borderRadius: radii.pill, backgroundColor: colors.border, alignSelf: 'center' },
  pinClose: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
})
