import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { ApiError } from '@finvault/api-client'
import { Bus, CheckCircle2, Plane, Ticket } from 'lucide-react-native'
import { Button } from '../../components/Button'
import { Screen } from '../../components/Screen'
import { ScreenHeader } from '../../components/ScreenHeader'
import { TextField } from '../../components/TextField'
import { api } from '../../lib/api'
import { formatVnd } from '../../lib/money'
import { colors, radii, spacing, typography } from '../../theme/tokens'
import { TransactionPinScreen, type TransactionPinAuthorization } from '../auth'

type TravelKind = 'BUS' | 'FLIGHT'

interface RouteOption {
  id: string
  operator: string
  code: string
  from: string
  to: string
  time: string
  seatOrClass: string
  price: string
}

interface MobileBookedTicket {
  id: string
  bookingCode: string
  kind: TravelKind
  operator: string
  routeCode: string
  from: string
  to: string
  departDate: string
  time: string
  passengerName: string
  passengerPhone: string
  seatOrClass: string
  amount: string
}

const BUS_ROUTES: RouteOption[] = [
  { id: 'bus-futa-sg-dl', operator: 'Phương Trang (FUTA)', code: 'FUTA-SGDL', from: 'TP. Hồ Chí Minh', to: 'Đà Lạt', time: '22:00 - 05:30', seatOrClass: 'Giường nằm VIP 34 chỗ', price: '290000' },
  { id: 'bus-thanhbuoi-sg-ct', operator: 'Thành Bưởi', code: 'TB-SGCT', from: 'TP. Hồ Chí Minh', to: 'Cần Thơ', time: '08:00 - 11:30', seatOrClass: 'Limousine 16 chỗ', price: '180000' },
  { id: 'bus-kumho-sg-vt', operator: 'Kumho Samco', code: 'KH-SGVT', from: 'TP. Hồ Chí Minh', to: 'Vũng Tàu', time: '09:30 - 11:45', seatOrClass: 'Limousine 9 chỗ', price: '190000' },
  { id: 'bus-sao-hn-sp', operator: 'Sao Việt', code: 'SV-HNSP', from: 'Hà Nội', to: 'Sa Pa', time: '07:00 - 12:30', seatOrClass: 'Cabin đôi VIP', price: '420000' },
]

const FLIGHT_ROUTES: RouteOption[] = [
  { id: 'flt-vn-sgn-han', operator: 'Vietnam Airlines', code: 'VN-240', from: 'TP. Hồ Chí Minh (SGN)', to: 'Hà Nội (HAN)', time: '08:15 - 10:25', seatOrClass: 'Phổ thông (Economy)', price: '1450000' },
  { id: 'flt-vj-sgn-dad', operator: 'Vietjet Air', code: 'VJ-624', from: 'TP. Hồ Chí Minh (SGN)', to: 'Đà Nẵng (DAD)', time: '13:40 - 15:00', seatOrClass: 'Eco + 7kg xách tay', price: '890000' },
  { id: 'flt-qh-han-pqc', operator: 'Bamboo Airways', code: 'QH-1621', from: 'Hà Nội (HAN)', to: 'Phú Quốc (PQC)', time: '10:30 - 12:45', seatOrClass: 'Economy Saver', price: '1320000' },
  { id: 'flt-vn-sgn-cxr', operator: 'Vietnam Airlines', code: 'VN-1344', from: 'TP. Hồ Chí Minh (SGN)', to: 'Nha Trang (CXR)', time: '16:10 - 17:20', seatOrClass: 'Phổ thông (Economy)', price: '760000' },
]

const BUS_SEATS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'D1', 'D2'] as const
const FLIGHT_CLASSES = [
  { id: 'ECONOMY', label: 'Phổ thông', extraPrice: 0 },
  { id: 'BAGGAGE_20KG', label: '+20kg hành lý', extraPrice: 250000 },
  { id: 'BUSINESS', label: 'Thương gia', extraPrice: 900000 },
] as const

const TICKETS_STORAGE_KEY = 'finvault.travel.tickets.v1'

async function loadSavedTickets(): Promise<MobileBookedTicket[]> {
  try {
    const raw = await SecureStore.getItemAsync(TICKETS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as MobileBookedTicket[]) : []
  } catch {
    return []
  }
}

async function saveTicket(ticket: MobileBookedTicket): Promise<MobileBookedTicket[]> {
  const current = await loadSavedTickets()
  const next = [ticket, ...current.filter((t) => t.id !== ticket.id)].slice(0, 6)
  try {
    await SecureStore.setItemAsync(TICKETS_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage errors.
  }
  return next
}

export function TravelScreen({
  defaultName = '',
  defaultPhone = '',
  onBack,
  onSettled,
}: {
  defaultName?: string
  defaultPhone?: string
  onBack: () => void
  onSettled?: () => void
}) {
  const [kind, setKind] = useState<TravelKind>('BUS')
  const [selected, setSelected] = useState<RouteOption>(BUS_ROUTES[0])
  const [selectedSeats, setSelectedSeats] = useState<string[]>(['A1'])
  const [flightClassId, setFlightClassId] = useState<string>(FLIGHT_CLASSES[0].id)
  const [flightQty, setFlightQty] = useState<number>(1)
  const [name, setName] = useState(defaultName)
  const [phone, setPhone] = useState(defaultPhone)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [pendingPayment, setPendingPayment] = useState<{ id: string; amount: string } | null>(null)
  const [activeTicket, setActiveTicket] = useState<MobileBookedTicket | null>(null)
  const [savedTickets, setSavedTickets] = useState<MobileBookedTicket[]>([])

  useEffect(() => {
    let active = true
    void loadSavedTickets().then((items) => {
      if (active) setSavedTickets(items)
    })
    void api.payments
      .getTravelBookings?.()
      .then((rows) => {
        if (active && Array.isArray(rows) && rows.length > 0) {
          setSavedTickets(rows as unknown as MobileBookedTicket[])
        }
      })
      .catch(() => {
        // Fallback to SecureStore if backend is not yet migrated.
      })
    return () => {
      active = false
    }
  }, [])

  const routes = kind === 'BUS' ? BUS_ROUTES : FLIGHT_ROUTES
  const activeFlightClass = FLIGHT_CLASSES.find((c) => c.id === flightClassId) ?? FLIGHT_CLASSES[0]
  const ticketCount = kind === 'BUS' ? Math.max(1, selectedSeats.length) : flightQty
  const totalAmount = String(
    ticketCount * (Number(selected.price) + (kind === 'FLIGHT' ? activeFlightClass.extraPrice : 0))
  )
  const seatOrClassLabel =
    kind === 'BUS'
      ? `Ghế ${selectedSeats.join(', ')} (${selected.seatOrClass})`
      : `${activeFlightClass.label} x${flightQty}`

  const toggleSeat = (seat: string) => {
    setSelectedSeats((prev) => {
      if (prev.includes(seat)) return prev.length > 1 ? prev.filter((s) => s !== seat) : prev
      return prev.length >= 4 ? prev : [...prev, seat]
    })
  }

  const handleCheckout = async () => {
    if (busy) return
    setError('')
    if (!name.trim()) {
      setError('Vui lòng nhập họ tên hành khách.')
      return
    }
    if (!/^0\d{9}$/.test(phone.trim())) {
      setError('Số điện thoại phải gồm 10 chữ số, bắt đầu bằng số 0.')
      return
    }
    setBusy(true)
    try {
      const key = typeof globalThis.crypto?.randomUUID === 'function'
        ? globalThis.crypto.randomUUID()
        : `travel-${Date.now()}`
      const created = await api.payments.checkout(
        {
          amount: totalAmount,
          type: kind === 'BUS' ? 'BUS_TICKET' : 'BILL_PAYMENT',
          referenceId: `${selected.code}-${new Date().toISOString().slice(0, 10)}`,
          callbackTopic: 'travel.booking',
        },
        key
      )
      setPendingPayment({ id: created.id, amount: totalAmount })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tạo đơn đặt vé.')
    } finally {
      setBusy(false)
    }
  }

  const handlePinSuccess = async (proof: TransactionPinAuthorization) => {
    const payment = pendingPayment
    setPendingPayment(null)
    if (!payment) return
    setBusy(true)
    setError('')
    try {
      await api.payments.confirm(payment.id, proof.transactionToken)
      const prefix = kind === 'BUS' ? 'FVX' : 'FVB'
      const ticket: MobileBookedTicket = {
        id: payment.id,
        bookingCode: `${prefix}${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        kind,
        operator: selected.operator,
        routeCode: selected.code,
        from: selected.from,
        to: selected.to,
        departDate: new Date().toISOString().slice(0, 10),
        time: selected.time,
        passengerName: name.trim().toUpperCase(),
        passengerPhone: phone.trim(),
        seatOrClass: seatOrClassLabel,
        amount: totalAmount,
      }
      const next = await saveTicket(ticket)
      setSavedTickets(next)
      setActiveTicket(ticket)
      void api.payments
        .createTravelBooking?.({
          paymentId: payment.id,
          bookingCode: ticket.bookingCode,
          kind: ticket.kind,
          operator: ticket.operator,
          routeCode: ticket.routeCode,
          from: ticket.from,
          to: ticket.to,
          departDate: ticket.departDate,
          departTime: selected.time.split(' - ')[0] ?? selected.time,
          arriveTime: selected.time.split(' - ')[1] ?? selected.time,
          passengerName: ticket.passengerName,
          passengerPhone: ticket.passengerPhone,
          seatOrClass: ticket.seatOrClass,
          amount: ticket.amount,
        })
        .catch(() => {
          // Keep local ticket if backend is not yet migrated.
        })
      onSettled?.()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Xác nhận thanh toán thất bại.')
    } finally {
      setBusy(false)
    }
  }

  if (activeTicket) {
    return (
      <Screen
        header={<ScreenHeader title="Vé điện tử" onBack={onBack} badge={false} />}
        footer={<Button label="Đặt vé khác" onPress={() => setActiveTicket(null)} />}
      >
        <View style={styles.card}>
          <View style={styles.successHeader}>
            <CheckCircle2 size={36} color={colors.success} />
            <Text style={styles.title}>Đặt vé thành công</Text>
            <Text style={styles.code}>Mã vé: {activeTicket.bookingCode}</Text>
          </View>
          <View style={styles.divider} />
          <Text style={styles.rowText}>Hãng: {activeTicket.operator} ({activeTicket.routeCode})</Text>
          <Text style={styles.rowText}>Tuyến: {activeTicket.from} → {activeTicket.to}</Text>
          <Text style={styles.rowText}>Ngày &amp; giờ: {activeTicket.departDate} · {activeTicket.time}</Text>
          <Text style={styles.rowText}>Chỗ / Hạng: {activeTicket.seatOrClass}</Text>
          <Text style={styles.rowText}>Hành khách: {activeTicket.passengerName} ({activeTicket.passengerPhone})</Text>
          <Text style={styles.amount}>Tổng tiền: {formatVnd(activeTicket.amount)}</Text>
        </View>
      </Screen>
    )
  }

  return (
    <>
      <Screen
        header={<ScreenHeader title="Đặt vé xe & Bay" onBack={onBack} badge={false} />}
        footer={
          <Button
            label={`Thanh toán ${formatVnd(totalAmount)}`}
            loading={busy}
            loadingLabel="Đang xử lý…"
            onPress={() => void handleCheckout()}
          />
        }
      >
        <View style={styles.tabs}>
          <Pressable
            onPress={() => { setKind('BUS'); setSelected(BUS_ROUTES[0]); setSelectedSeats(['A1']); setError('') }}
            style={[styles.tab, kind === 'BUS' && styles.tabActive]}
          >
            <Bus size={18} color={kind === 'BUS' ? colors.primaryForeground : colors.text} />
            <Text style={[styles.tabText, kind === 'BUS' && styles.tabTextActive]}>Vé xe khách</Text>
          </Pressable>
          <Pressable
            onPress={() => { setKind('FLIGHT'); setSelected(FLIGHT_ROUTES[0]); setFlightQty(1); setError('') }}
            style={[styles.tab, kind === 'FLIGHT' && styles.tabActive]}
          >
            <Plane size={18} color={kind === 'FLIGHT' ? colors.primaryForeground : colors.text} />
            <Text style={[styles.tabText, kind === 'FLIGHT' && styles.tabTextActive]}>Vé máy bay</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Chọn chuyến</Text>
          {routes.map((route) => {
            const active = selected.id === route.id
            return (
              <Pressable
                key={route.id}
                onPress={() => setSelected(route)}
                style={[styles.routeCard, active && styles.routeActive]}
              >
                <View style={styles.routeTop}>
                  <Text style={styles.routeOperator}>{route.operator}</Text>
                  <Text style={styles.routePrice}>{formatVnd(route.price)}</Text>
                </View>
                <Text style={styles.rowText}>{route.from} → {route.to}</Text>
                <Text style={styles.caption}>{route.time} · {route.seatOrClass}</Text>
              </Pressable>
            )
          })}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            {kind === 'BUS' ? 'Chọn ghế ngồi (tối đa 4)' : 'Chọn hạng vé & số lượng'}
          </Text>
          {kind === 'BUS' ? (
            <View style={styles.seatGrid}>
              {BUS_SEATS.map((seat) => {
                const active = selectedSeats.includes(seat)
                return (
                  <Pressable
                    key={seat}
                    onPress={() => toggleSeat(seat)}
                    style={[styles.seatChip, active && styles.seatChipActive]}
                  >
                    <Text style={[styles.seatText, active && styles.seatTextActive]}>Ghế {seat}</Text>
                  </Pressable>
                )
              })}
            </View>
          ) : (
            <View style={styles.flightClassWrap}>
              {FLIGHT_CLASSES.map((item) => {
                const active = flightClassId === item.id
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setFlightClassId(item.id)}
                    style={[styles.seatChip, active && styles.seatChipActive]}
                  >
                    <Text style={[styles.seatText, active && styles.seatTextActive]}>
                      {item.label} {item.extraPrice > 0 ? `(+${formatVnd(String(item.extraPrice))})` : ''}
                    </Text>
                  </Pressable>
                )
              })}
              <View style={styles.qtyRow}>
                <Text style={styles.rowText}>Số lượng vé</Text>
                <View style={styles.qtyControls}>
                  <Pressable onPress={() => setFlightQty((q) => Math.max(1, q - 1))} style={styles.qtyBtn}>
                    <Text style={styles.qtyBtnText}>-</Text>
                  </Pressable>
                  <Text style={styles.qtyValue}>{flightQty}</Text>
                  <Pressable onPress={() => setFlightQty((q) => Math.min(4, q + 1))} style={styles.qtyBtn}>
                    <Text style={styles.qtyBtnText}>+</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Thông tin hành khách</Text>
          <TextField label="Họ tên hành khách" value={name} onChangeText={setName} placeholder="Nguyễn Văn An" />
          <TextField
            label="Số điện thoại nhận vé"
            value={phone}
            onChangeText={(v) => setPhone(v.replace(/\D/g, '').slice(0, 10))}
            keyboardType="phone-pad"
            placeholder="0912345678"
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>

        {savedTickets.length > 0 ? (
          <View style={styles.card}>
            <View style={styles.savedHeader}>
              <Ticket size={16} color={colors.primary} />
              <Text style={styles.sectionTitle}>Vé đã đặt gần đây</Text>
            </View>
            {savedTickets.map((item) => (
              <Pressable
                key={item.id}
                onPress={() => setActiveTicket(item)}
                style={styles.routeCard}
              >
                <View style={styles.routeTop}>
                  <Text style={styles.routeOperator}>{item.bookingCode} · {item.operator}</Text>
                  <Text style={styles.routePrice}>{formatVnd(item.amount)}</Text>
                </View>
                <Text style={styles.caption}>{item.from} → {item.to} ({item.departDate})</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </Screen>

      {pendingPayment ? (
        <TransactionPinScreen
          request={{
            origin: 'payment',
            paymentId: pendingPayment.id,
            amount: pendingPayment.amount.replace(/\.0+$/, ''),
            recipientLabel: `${selected.operator}: ${selected.from} → ${selected.to}`,
          }}
          onCancel={() => setPendingPayment(null)}
          onSuccess={(proof) => void handlePinSuccess(proof)}
        />
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: spacing.sm },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
    borderRadius: radii.control,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { ...typography.button, color: colors.text },
  tabTextActive: { color: colors.primaryForeground },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  sectionTitle: { ...typography.sectionTitle, color: colors.text },
  routeCard: {
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 4,
  },
  routeActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  routeTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  routeOperator: { ...typography.button, color: colors.text },
  routePrice: { ...typography.button, color: colors.primary },
  rowText: { ...typography.body, color: colors.text },
  caption: { ...typography.caption, color: colors.textMuted },
  error: { ...typography.caption, color: colors.error },
  successHeader: { alignItems: 'center', gap: spacing.xs },
  title: { ...typography.screenTitle, color: colors.text },
  code: { ...typography.button, color: colors.primary },
  divider: { height: 1, backgroundColor: colors.border },
  amount: { ...typography.sectionTitle, color: colors.primary },
  seatGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  flightClassWrap: { gap: spacing.xs },
  seatChip: {
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  seatChipActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  seatText: { ...typography.caption, color: colors.text, fontWeight: '600' },
  seatTextActive: { color: colors.primary },
  qtyRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.xs },
  qtyControls: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  qtyBtn: {
    width: 32,
    height: 32,
    borderRadius: radii.small,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBtnText: { ...typography.button, color: colors.text },
  qtyValue: { ...typography.button, color: colors.text, minWidth: 20, textAlign: 'center' },
  savedHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
})
