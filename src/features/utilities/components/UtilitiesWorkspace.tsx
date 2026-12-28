import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AlertCircle, Loader2, Receipt, RefreshCw, ShieldCheck, Smartphone, Ticket, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/common/EmptyState'
import { QueryBoundary } from '@/components/common/QueryBoundary'
import { PinModal, useAuthStore } from '@/features/auth'
import {
  VoucherPickerModal,
  usePreviewVoucher,
  voucherKeys,
  type VoucherPaymentType,
  type VoucherPreviewResponse
} from '@/features/voucher'
import { useWalletMe, walletKeys } from '@/features/wallet'
import { errorCode, errorMessage } from '@/lib/apiResponse'
import { formatVnd, isGreaterThanOrEqual, isValidMoneyInput } from '@/lib/format'
import { toast } from 'sonner'
import { BILL_PROVIDERS, billProviderLabel } from '../constants'
import {
  classifyConfirmError,
  isRetryableCheckoutError,
  isVoucherErrorCode,
  utilitiesErrorMessage
} from '../errors'
import { resolveIdempotencyKey, type IntentKey } from '../idempotency'
import {
  utilitiesKeys,
  useBillLookup,
  useConfirmUtilityPayment,
  useCreateTopup,
  useCreateTravelBooking,
  usePayBill,
  useTravelBooking,
  useTravelRoutes,
  useTravelSeats,
  useUtilityOrder
} from '../queries'
import {
  billLookupSchema,
  billPayIntent,
  billPaySchema,
  buildBillPayPayload,
  topupFormSchema,
  topupIntent,
  travelBookingFormSchema,
  travelBookingIntent
} from '../schemas'
import type {
  BillLookupRequest,
  BillPayPayload,
  CheckoutAttempt,
  CheckoutKind,
  CreateTravelBookingPayload,
  TopupPayload,
  TravelBookingView,
  TravelKind,
  TravelRoute,
  UtilityNotice,
  UtilityOrderView
} from '../types'
import { BillPaymentForm } from './BillPaymentForm'
import { OrderStatusPanel } from './OrderStatusPanel'
import { PaymentSummary } from './PaymentSummary'
import {
  loadRecentTopupPhones,
  loadSavedBills,
  savePaidBill,
  saveRecentTopupPhone,
  type SavedBillItem
} from '../recentStorage'
import { TopupForm } from './TopupForm'
import { TravelBookingForm } from './TravelBookingForm'
import { TravelBookingStatusPanel } from './TravelBookingStatusPanel'
import { TravelMyTickets } from './TravelMyTickets'

type PayableOrder = UtilityOrderView & { paymentId: string }
type PayableTravel = TravelBookingView & { paymentId: string }

/**
 * A created order holds the wallet for 5 minutes (payment-service constant).
 * Closing the PIN modal does not cancel it, so the UI keeps it resumable with
 * the exact same `paymentId`/`amount` instead of creating a new order.
 */
const UNPAID_ORDER_NOTE =
  'Đơn đã tạo nhưng chưa thanh toán. Bấm "Thanh toán" để nhập PIN lại (đơn được giữ tối đa 5 phút).'

function UtilitiesLoading({ label }: { label: string }) {
  return (
    <div
      role="status"
      className="flex min-h-[220px] items-center justify-center rounded-xl border border-border bg-card/40"
    >
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span>{label}</span>
      </div>
    </div>
  )
}

export function UtilitiesWorkspace() {
  const ownerId = useAuthStore((state) => state.user?.id ?? '')
  const wallet = useWalletMe()

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
            <Receipt className="h-4 w-4" />
            <span>Tiện ích đời sống &amp; Viễn thông</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Thanh toán hóa đơn &amp; Nạp điện thoại
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Nạp tiền điện thoại và thanh toán hóa đơn sinh hoạt qua ví FinVault
          </p>
        </div>

        <div className="flex items-center gap-3 self-start rounded-2xl border border-border bg-card px-4 py-2.5 shadow-sm sm:self-auto">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-muted-foreground">Số dư khả dụng</div>
            <div className="text-base font-bold text-foreground">
              {wallet.data ? formatVnd(wallet.data.availableBalance) : '—'}
            </div>
          </div>
        </div>
      </div>

      <QueryBoundary
        query={wallet}
        skeleton={<UtilitiesLoading label="Đang tải thông tin ví…" />}
        isEmpty={(data) => !data}
        emptyFallback={
          <EmptyState
            title="Chưa có thông tin ví"
            description="Không tìm thấy ví FinVault của tài khoản này. Vui lòng tải lại trang hoặc đăng nhập lại."
          />
        }
      >
        {(data) => <UtilitiesWorkspaceContent key={ownerId} ownerId={ownerId} balance={data.availableBalance} />}
      </QueryBoundary>
    </div>
  )
}

function UtilitiesWorkspaceContent({ ownerId, balance }: { ownerId: string; balance: string }) {
  const queryClient = useQueryClient()
  const accountPhone = useAuthStore((state) => state.user?.phone ?? '')
  const normalizedAccountPhone = accountPhone.replace(/[^\d+]/g, '')
  const [activeTab, setActiveTab] = useState<CheckoutKind>('TOPUP')
  const [recentPhones, setRecentPhones] = useState<string[]>(() => loadRecentTopupPhones(ownerId))
  const [savedBills, setSavedBills] = useState<SavedBillItem[]>(() => loadSavedBills(ownerId))

  const [topupPhone, setTopupPhone] = useState(() => normalizedAccountPhone)
  const phoneEditedRef = useRef(false)
  const [topupAmount, setTopupAmount] = useState<string>('100000')
  const [topupError, setTopupError] = useState<string | null>(null)

  useEffect(() => {
    if (!phoneEditedRef.current && normalizedAccountPhone) {
      setTopupPhone(normalizedAccountPhone)
    }
  }, [normalizedAccountPhone])

  const [billProvider, setBillProvider] = useState<string>(BILL_PROVIDERS[0].code)
  const [billCustomerCode, setBillCustomerCode] = useState('')
  const [billError, setBillError] = useState<string | null>(null)
  const [lookupRequest, setLookupRequest] = useState<BillLookupRequest | null>(null)

  const [travelKind, setTravelKind] = useState<TravelKind>('BUS')
  const [fromFilterInput, setFromFilterInput] = useState('')
  const [toFilterInput, setToFilterInput] = useState('')
  const [appliedTravelFilter, setAppliedTravelFilter] = useState<{ from: string; to: string }>({
    from: '',
    to: ''
  })
  const [selectedRoute, setSelectedRoute] = useState<TravelRoute | null>(null)
  const [selectedSeats, setSelectedSeats] = useState<string[]>([])
  const [departDate, setDepartDate] = useState(() =>
    new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)
  )
  const [passengerName, setPassengerName] = useState('')
  const [passengerPhone, setPassengerPhone] = useState(() => normalizedAccountPhone)
  const [travelError, setTravelError] = useState<string | null>(null)
  const [pinTravel, setPinTravel] = useState<PayableTravel | null>(null)
  const [activeTravelBookingId, setActiveTravelBookingId] = useState<string | null>(null)

  const [pinOrder, setPinOrder] = useState<PayableOrder | null>(null)
  const [reauthOrder, setReauthOrder] = useState<PayableOrder | null>(null)
  const [abandonedOrder, setAbandonedOrder] = useState<PayableOrder | null>(null)
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null)
  const [lastAttempt, setLastAttempt] = useState<CheckoutAttempt | null>(null)
  const [notice, setNotice] = useState<UtilityNotice | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [selectedVoucherCode, setSelectedVoucherCode] = useState<string | null>(null)
  const [voucherPreview, setVoucherPreview] = useState<VoucherPreviewResponse | null>(null)
  const [voucherModalOpen, setVoucherModalOpen] = useState(false)

  const attemptKeyRef = useRef<IntentKey | null>(null)
  const executingRef = useRef(false)
  const previewSeqRef = useRef(0)
  /** Set before `onSuccess` so the modal's follow-up close is not "unpaid". */
  const paymentSubmittedRef = useRef(false)
  const lastOrderStatusRef = useRef<string | null>(null)

  const billLookup = useBillLookup(lookupRequest)
  const activeBill = billLookup.isError ? undefined : billLookup.data
  const travelRoutes = useTravelRoutes({
    kind: travelKind,
    from: appliedTravelFilter.from || undefined,
    to: appliedTravelFilter.to || undefined,
    departDate
  })
  const travelSeatsQuery = useTravelSeats(
    selectedRoute && departDate
      ? { kind: travelKind, routeCode: selectedRoute.routeCode, departDate }
      : null
  )
  const createTopup = useCreateTopup()
  const payBill = usePayBill()
  const createTravelBooking = useCreateTravelBooking()
  const confirmPayment = useConfirmUtilityPayment()
  const previewVoucherMutation = usePreviewVoucher()
  const orderQuery = useUtilityOrder(activeOrderId)
  const travelBookingQuery = useTravelBooking(activeTravelBookingId)
  const orderData = orderQuery.data

  const clearVoucher = () => {
    previewSeqRef.current += 1
    setSelectedVoucherCode(null)
    setVoucherPreview(null)
  }

  const runVoucherPreview = async (
    code: string,
    paymentType: VoucherPaymentType,
    amount: string
  ) => {
    if (!isValidMoneyInput(amount) || amount === '0') {
      clearVoucher()
      return
    }
    const seq = ++previewSeqRef.current
    setSelectedVoucherCode(code)
    try {
      const res = await previewVoucherMutation.mutateAsync({
        voucherCode: code,
        paymentType,
        amount
      })
      if (seq !== previewSeqRef.current) return
      if (!res.eligible) {
        toast.error(res.reason || 'Mã voucher chưa đủ điều kiện áp dụng cho giao dịch này.')
        setSelectedVoucherCode(null)
        setVoucherPreview(null)
        return
      }
      setVoucherPreview(res)
    } catch (err) {
      if (seq !== previewSeqRef.current) return
      toast.error(errorMessage(err))
      setSelectedVoucherCode(null)
      setVoucherPreview(null)
    }
  }

  const handleSelectVoucher = (code: string | null) => {
    setAbandonedOrder(null)
    if (!code) {
      clearVoucher()
      return
    }
    const paymentType: VoucherPaymentType =
      activeTab === 'TOPUP'
        ? 'PHONE_TOPUP'
        : activeTab === 'BILLS'
          ? 'BILL_PAYMENT'
          : travelKind === 'TRAIN'
            ? 'TRAIN_TICKET'
            : travelKind === 'MOVIE'
              ? 'MOVIE_TICKET'
              : 'BUS_TICKET'
    const travelAmount =
      selectedRoute && selectedSeats.length > 0
        ? (BigInt(selectedRoute.price) * BigInt(selectedSeats.length)).toString()
        : ''
    const amountForPreview =
      activeTab === 'TOPUP'
        ? topupAmount
        : activeTab === 'BILLS'
          ? (activeBill?.amount ?? '')
          : travelAmount
    void runVoucherPreview(code, paymentType, amountForPreview)
  }

  // The wallet changes on confirm (hold) and on every server-side transition,
  // not just at the terminal state. The client never adds/subtracts balances.
  useEffect(() => {
    const status = orderData?.status
    if (!status || status === lastOrderStatusRef.current) return
    lastOrderStatusRef.current = status
    if (status === 'SUCCESS' && orderData) {
      if (orderData.type === 'TELCO_TOPUP') {
        saveRecentTopupPhone(ownerId, orderData.target)
      } else if (orderData.providerCode) {
        const matchedLookup =
          billLookup.data?.provider === orderData.providerCode &&
          billLookup.data?.customerCode === orderData.target
            ? billLookup.data.customerName
            : undefined
        savePaidBill(ownerId, {
          provider: orderData.providerCode,
          customerCode: orderData.target,
          customerName: matchedLookup,
        })
        queryClient.removeQueries({ queryKey: utilitiesKeys.bills() })
      }
    }
    void queryClient.invalidateQueries({ queryKey: walletKeys.me() })
  }, [billLookup.data, orderData, ownerId, queryClient])

  const openPin = (order: PayableOrder) => {
    paymentSubmittedRef.current = false
    setAbandonedOrder(null)
    setPinOrder(order)
  }

  const executeAttempt = async (attempt: CheckoutAttempt) => {
    if (executingRef.current) return
    executingRef.current = true
    setSubmitting(true)
    setNotice(null)
    try {
      if (attempt.kind === 'TRAVEL') {
        const booking = await createTravelBooking.mutateAsync({
          payload: attempt.payload as CreateTravelBookingPayload,
          idempotencyKey: attempt.key
        })
        const payableAmount = booking.finalAmount || booking.amount
        const isValidPayable =
          payableAmount === '0'
            ? Boolean(booking.voucherCode)
            : isValidMoneyInput(payableAmount) && payableAmount !== '0'
        if (typeof booking.paymentId !== 'string' || !booking.paymentId.trim() || !isValidPayable) {
          setNotice({
            kind: 'retry',
            text: 'Đơn đặt vé chưa đủ thông tin thanh toán hợp lệ. Bấm "Thử lại" để kiểm tra lại.',
            action: 'CHECKOUT'
          })
          return
        }
        paymentSubmittedRef.current = false
        setPinTravel({ ...booking, paymentId: booking.paymentId })
        return
      }

      const order =
        attempt.kind === 'TOPUP'
          ? await createTopup.mutateAsync({
              payload: attempt.payload as TopupPayload,
              idempotencyKey: attempt.key
            })
          : await payBill.mutateAsync({
              payload: attempt.payload as BillPayPayload,
              idempotencyKey: attempt.key
            })

      const payableAmount = order.finalAmount ?? order.amount
      const isValidPayable =
        payableAmount === '0'
          ? Boolean(order.voucherCode)
          : isValidMoneyInput(payableAmount) && payableAmount !== '0'

      if (typeof order.paymentId !== 'string' || !order.paymentId.trim() || !isValidPayable) {
        setNotice({
          kind: 'retry',
          text: 'Đơn hàng chưa đủ thông tin thanh toán hợp lệ. Chưa mở PIN; bấm "Thử lại" để kiểm tra bằng cùng yêu cầu.',
          action: 'CHECKOUT'
        })
        return
      }
      // Keep the server order amount bound to its non-null payment ID.
      openPin({ ...order, paymentId: order.paymentId })
    } catch (error) {
      if (isVoucherErrorCode(errorCode(error))) {
        clearVoucher()
      }
      if (isRetryableCheckoutError(error)) {
        setNotice({
          kind: 'retry',
          text: 'Yêu cầu đang được xử lý, vui lòng không thực hiện lại. Bấm "Thử lại" để gửi lại bằng cùng mã giao dịch.',
          action: 'CHECKOUT'
        })
      } else {
        setNotice({ kind: 'error', text: utilitiesErrorMessage(error) })
      }
    } finally {
      executingRef.current = false
      setSubmitting(false)
    }
  }

  const startAttempt = (attempt: CheckoutAttempt) => {
    setAbandonedOrder(null)
    setLastAttempt(attempt)
    void executeAttempt(attempt)
  }

  const handlePayTopup = () => {
    setTopupError(null)
    const parsed = topupFormSchema.safeParse({ phone: topupPhone, amount: topupAmount })
    if (!parsed.success) {
      setTopupError(parsed.error.issues[0]?.message ?? 'Thông tin nạp tiền chưa hợp lệ.')
      return
    }
    const appliedVoucherCode =
      selectedVoucherCode && voucherPreview?.eligible ? selectedVoucherCode : undefined
    const payableAmount = appliedVoucherCode ? voucherPreview!.finalAmount : parsed.data.amount
    if (!isGreaterThanOrEqual(balance, payableAmount)) {
      setTopupError('Số dư ví không đủ để thực hiện giao dịch này.')
      return
    }
    const payload: TopupPayload = {
      ...parsed.data,
      ...(appliedVoucherCode ? { voucherCode: appliedVoucherCode } : {})
    }
    const intent = topupIntent(payload)
    attemptKeyRef.current = resolveIdempotencyKey(attemptKeyRef.current, intent)
    startAttempt({
      kind: 'TOPUP',
      intent,
      key: attemptKeyRef.current.key,
      payload
    })
  }

  const handlePayBill = () => {
    setBillError(null)
    if (!activeBill) {
      setBillError('Vui lòng tra cứu hóa đơn trước khi thanh toán.')
      return
    }
    const parsed = billPaySchema.safeParse({
      provider: billProvider,
      customerCode: billCustomerCode,
      amount: activeBill.amount
    })
    if (!parsed.success) {
      setBillError(parsed.error.issues[0]?.message ?? 'Thông tin hóa đơn chưa hợp lệ.')
      return
    }
    if (
      activeBill.provider !== parsed.data.provider ||
      activeBill.customerCode !== parsed.data.customerCode
    ) {
      setBillError('Thông tin hóa đơn đã thay đổi. Vui lòng tra cứu lại.')
      return
    }
    const appliedVoucherCode =
      selectedVoucherCode && voucherPreview?.eligible ? selectedVoucherCode : undefined
    const payableAmount = appliedVoucherCode ? voucherPreview!.finalAmount : parsed.data.amount
    if (!isGreaterThanOrEqual(balance, payableAmount)) {
      setBillError('Số dư ví không đủ để thanh toán hóa đơn này.')
      return
    }

    const payload = buildBillPayPayload(
      {
        ...activeBill,
        provider: parsed.data.provider,
        customerCode: parsed.data.customerCode
      },
      appliedVoucherCode
    )
    const intent = billPayIntent(payload)
    attemptKeyRef.current = resolveIdempotencyKey(attemptKeyRef.current, intent)
    startAttempt({ kind: 'BILLS', intent, key: attemptKeyRef.current.key, payload })
  }

  const handlePayTravel = () => {
    setTravelError(null)
    if (!selectedRoute) {
      setTravelError('Vui lòng chọn chuyến đi hoặc suất chiếu trước khi thanh toán.')
      return
    }
    if (selectedSeats.length === 0) {
      setTravelError('Vui lòng chọn ít nhất 1 ghế trên sơ đồ.')
      return
    }
    const parsed = travelBookingFormSchema.safeParse({
      kind: travelKind,
      routeCode: selectedRoute.routeCode,
      departDate,
      passengerName,
      passengerPhone,
      seatCount: selectedSeats.length
    })
    if (!parsed.success) {
      setTravelError(parsed.error.issues[0]?.message ?? 'Thông tin đặt vé chưa hợp lệ.')
      return
    }
    const originalAmount = (BigInt(selectedRoute.price) * BigInt(selectedSeats.length)).toString()
    const appliedVoucherCode =
      selectedVoucherCode && voucherPreview?.eligible ? selectedVoucherCode : undefined
    const payableAmount = appliedVoucherCode ? voucherPreview!.finalAmount : originalAmount
    if (!isGreaterThanOrEqual(balance, payableAmount)) {
      setTravelError('Số dư ví không đủ để thanh toán vé này.')
      return
    }
    const payload: CreateTravelBookingPayload = {
      ...parsed.data,
      selectedSeats,
      seatOrClass: selectedSeats.join(', '),
      ...(appliedVoucherCode ? { voucherCode: appliedVoucherCode } : {})
    }
    const intent = travelBookingIntent(payload)
    attemptKeyRef.current = resolveIdempotencyKey(attemptKeyRef.current, intent)
    startAttempt({
      kind: 'TRAVEL',
      intent,
      key: attemptKeyRef.current.key,
      payload
    })
  }

  const handlePay = () => {
    if (submitting) return
    if (activeTab === 'TOPUP') handlePayTopup()
    else if (activeTab === 'BILLS') handlePayBill()
    else handlePayTravel()
  }

  const switchTab = (tab: CheckoutKind) => {
    if (tab === activeTab) return
    // The unpaid banner belongs to the form content that created the order.
    setAbandonedOrder(null)
    clearVoucher()
    setActiveTab(tab)
  }

  const handleLookup = () => {
    setBillError(null)
    setAbandonedOrder(null)
    clearVoucher()
    const parsed = billLookupSchema.safeParse({
      provider: billProvider,
      customerCode: billCustomerCode
    })
    if (!parsed.success) {
      setBillError(parsed.error.issues[0]?.message ?? 'Thông tin tra cứu chưa hợp lệ.')
      return
    }
    if (
      lookupRequest?.provider === parsed.data.provider &&
      lookupRequest.customerCode === parsed.data.customerCode
    ) {
      void billLookup.refetch()
      return
    }
    setLookupRequest(parsed.data)
  }

  const handleQuickSelectBill = (provider: string, customerCode: string) => {
    setBillError(null)
    setAbandonedOrder(null)
    setBillProvider(provider)
    setBillCustomerCode(customerCode)
    const parsed = billLookupSchema.safeParse({ provider, customerCode })
    if (!parsed.success) return
    if (
      lookupRequest?.provider === parsed.data.provider &&
      lookupRequest.customerCode === parsed.data.customerCode
    ) {
      void billLookup.refetch()
      return
    }
    setLookupRequest(parsed.data)
  }

  const handlePinSuccess = async (transactionToken: string) => {
    const order = pinOrder
    if (!order?.paymentId) return
    setPinOrder(null)
    setReauthOrder(null)
    setAbandonedOrder(null)
    setSubmitting(true)
    try {
      await confirmPayment.mutateAsync({
        paymentId: order.paymentId,
        transactionToken
      })
      setActiveOrderId(order.orderId)
      setNotice(null)
      // The hold/release happens immediately; do not wait for a terminal state.
      void queryClient.invalidateQueries({ queryKey: walletKeys.me() })
      void queryClient.invalidateQueries({ queryKey: voucherKeys.all })
    } catch (error) {
      const kind = classifyConfirmError(error)
      if (kind === 'RESUME_POLLING') {
        // Outcome unknown or already handled: watch the order, never confirm again.
        setNotice({
          kind: 'info',
          text: 'Thanh toán đang được xử lý. FinVault sẽ tự cập nhật kết quả, vui lòng không thực hiện lại.'
        })
        setActiveOrderId(order.orderId)
      } else if (kind === 'EXPIRED') {
        // The hold is gone. The backend will move the order to FAILED; only poll.
        setNotice({ kind: 'error', text: utilitiesErrorMessage(error) })
        setActiveOrderId(order.orderId)
      } else if (kind === 'REAUTH') {
        setReauthOrder(order)
        setNotice({
          kind: 'error',
          text: utilitiesErrorMessage(error),
          action: 'REAUTH'
        })
      } else {
        // Definite rejection (403/409 CONFLICT/...): explain, do not ask for PIN again.
        setNotice({ kind: 'error', text: utilitiesErrorMessage(error) })
      }
    } finally {
      setSubmitting(false)
    }
  }

  /** Closing the PIN modal leaves a server-side unpaid order; keep it resumable. */
  const handlePinCancel = () => {
    const order = pinOrder
    setPinOrder(null)
    if (order && !paymentSubmittedRef.current) {
      setAbandonedOrder(order)
    }
  }

  const handleRetryCheckout = () => {
    if (lastAttempt) void executeAttempt(lastAttempt)
  }

  const handleReauth = () => {
    if (reauthOrder) {
      setNotice(null)
      openPin(reauthOrder)
    }
  }

  const handlePinTravelSuccess = async (transactionToken: string) => {
    const booking = pinTravel
    if (!booking?.paymentId) return
    setPinTravel(null)
    setSubmitting(true)
    try {
      await confirmPayment.mutateAsync({
        paymentId: booking.paymentId,
        transactionToken
      })
      setActiveTravelBookingId(booking.id)
      setNotice(null)
      void queryClient.invalidateQueries({ queryKey: walletKeys.me() })
      void queryClient.invalidateQueries({ queryKey: voucherKeys.all })
      void queryClient.invalidateQueries({ queryKey: utilitiesKeys.travel() })
    } catch (error) {
      const kind = classifyConfirmError(error)
      if (kind === 'RESUME_POLLING' || kind === 'EXPIRED') {
        setActiveTravelBookingId(booking.id)
      } else {
        setNotice({ kind: 'error', text: utilitiesErrorMessage(error) })
      }
    } finally {
      setSubmitting(false)
    }
  }

  const resetFlow = () => {
    setActiveOrderId(null)
    setActiveTravelBookingId(null)
    setPinOrder(null)
    setPinTravel(null)
    setReauthOrder(null)
    setAbandonedOrder(null)
    setNotice(null)
    setLastAttempt(null)
    attemptKeyRef.current = null
    paymentSubmittedRef.current = false
    lastOrderStatusRef.current = null
    setLookupRequest(null)
    setTopupError(null)
    setBillError(null)
    setTravelError(null)
    setSelectedSeats([])
    setRecentPhones(loadRecentTopupPhones(ownerId))
    setSavedBills(loadSavedBills(ownerId))
    clearVoucher()
    void queryClient.invalidateQueries({ queryKey: walletKeys.me() })
    void queryClient.invalidateQueries({ queryKey: voucherKeys.all })
    void queryClient.invalidateQueries({ queryKey: utilitiesKeys.travel() })
  }

  if (activeTravelBookingId) {
    return (
      <QueryBoundary
        query={travelBookingQuery}
        skeleton={<UtilitiesLoading label="Đang tải thông tin vé đặt…" />}
      >
        {(booking) => (
          <TravelBookingStatusPanel
            booking={booking}
            onReset={resetFlow}
            onResumePay={
              booking.status === 'PENDING_PAYMENT' && booking.paymentId
                ? () => {
                    paymentSubmittedRef.current = false
                    setActiveTravelBookingId(null)
                    setPinTravel({ ...booking, paymentId: booking.paymentId! })
                  }
                : undefined
            }
            notice={notice?.text}
          />
        )}
      </QueryBoundary>
    )
  }

  if (activeOrderId) {
    return (
      <QueryBoundary
        query={orderQuery}
        skeleton={<UtilitiesLoading label="Đang tải trạng thái đơn hàng…" />}
      >
        {(order) => (
          <OrderStatusPanel
            order={order}
            onReset={resetFlow}
            slowPolling={orderQuery.slowPolling}
            notice={notice?.text}
          />
        )}
      </QueryBoundary>
    )
  }

  const isTopup = activeTab === 'TOPUP'
  const isBills = activeTab === 'BILLS'
  const isTravel = activeTab === 'TRAVEL'
  const currentAmount = isTopup
    ? topupAmount
    : isBills
      ? (activeBill?.amount ?? '')
      : selectedRoute && selectedSeats.length > 0
        ? (BigInt(selectedRoute.price) * BigInt(selectedSeats.length)).toString()
        : ''
  const activeVoucherDiscount = voucherPreview?.eligible ? voucherPreview.discountAmount : null
  const activeFinalAmount = voucherPreview?.eligible ? voucherPreview.finalAmount : null
  const payableAmountForCheck = activeFinalAmount ?? currentAmount
  const insufficient =
    Boolean(currentAmount) && !isGreaterThanOrEqual(balance, payableAmountForCheck)
  const currentVoucherPaymentType: VoucherPaymentType = isTopup
    ? 'PHONE_TOPUP'
    : isBills
      ? 'BILL_PAYMENT'
      : travelKind === 'TRAIN'
        ? 'TRAIN_TICKET'
        : travelKind === 'MOVIE'
          ? 'MOVIE_TICKET'
          : 'BUS_TICKET'
  const serviceName = isTopup
    ? `Nạp điện thoại ${topupPhone || '—'}`
    : isBills
      ? `${billProviderLabel(billProvider)}${
          activeBill ? ` - ${activeBill.customerCode}` : ''
        }`
      : selectedRoute
        ? selectedSeats.length > 0
          ? `${selectedRoute.operator} (${selectedSeats.join(', ')})`
          : `${selectedRoute.operator} (chưa chọn ghế)`
        : 'Đặt vé Xe / Tàu / Phim (chưa chọn chuyến)'

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 border-b border-border pb-4">
        <Button
          type="button"
          onClick={() => switchTab('TOPUP')}
          disabled={submitting}
          className={`h-11 cursor-pointer gap-2 rounded-xl px-5 text-xs font-semibold transition-all sm:text-sm ${
            isTopup
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          <Smartphone className="h-4 w-4" />
          <span>Nạp điện thoại di động</span>
        </Button>
        <Button
          type="button"
          onClick={() => switchTab('BILLS')}
          disabled={submitting}
          className={`h-11 cursor-pointer gap-2 rounded-xl px-5 text-xs font-semibold transition-all sm:text-sm ${
            isBills
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          <Receipt className="h-4 w-4" />
          <span>Thanh toán hóa đơn sinh hoạt</span>
        </Button>
        <Button
          type="button"
          onClick={() => switchTab('TRAVEL')}
          disabled={submitting}
          className={`h-11 cursor-pointer gap-2 rounded-xl px-5 text-xs font-semibold transition-all sm:text-sm ${
            isTravel
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          <Ticket className="h-4 w-4" />
          <span>Đặt vé (Tàu / Xe / Phim)</span>
        </Button>
      </div>

      {notice && (
        <div
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs font-medium ${
            notice.kind === 'error'
              ? 'border-destructive/20 bg-destructive/10 text-destructive'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
          }`}
        >
          <span className="flex items-start gap-2">
            {notice.kind === 'error' ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
            )}
            <span>{notice.text}</span>
          </span>
          {notice.action === 'CHECKOUT' && (
            <Button
              type="button"
              size="sm"
              onClick={handleRetryCheckout}
              disabled={submitting}
              className="h-8 gap-1.5 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Thử lại
            </Button>
          )}
          {notice.action === 'REAUTH' && (
            <Button
              type="button"
              size="sm"
              onClick={handleReauth}
              disabled={submitting}
              className="h-8 gap-1.5 text-xs"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Xác thực lại
            </Button>
          )}
        </div>
      )}

      {abandonedOrder && !pinOrder && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs font-medium text-amber-800 dark:text-amber-300"
        >
          <span className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{UNPAID_ORDER_NOTE}</span>
          </span>
          <Button
            type="button"
            size="sm"
            onClick={() => openPin(abandonedOrder)}
            disabled={submitting}
            className="h-8 gap-1.5 text-xs"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Thanh toán
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {isTopup ? (
            <TopupForm
              phone={topupPhone}
              amount={topupAmount}
              onPhoneChange={(value) => {
                phoneEditedRef.current = true
                setAbandonedOrder(null)
                setTopupPhone(value)
              }}
              onAmountChange={(value) => {
                setAbandonedOrder(null)
                setTopupAmount(value)
                if (selectedVoucherCode) {
                  void runVoucherPreview(selectedVoucherCode, 'PHONE_TOPUP', value)
                }
              }}
              recentPhones={recentPhones}
              disabled={submitting}
              error={topupError}
            />
          ) : isBills ? (
            <BillPaymentForm
              provider={billProvider}
              customerCode={billCustomerCode}
              onProviderChange={(value) => {
                setBillProvider(value)
                setLookupRequest(null)
                setBillError(null)
                setAbandonedOrder(null)
              }}
              onCustomerCodeChange={(value) => {
                setBillCustomerCode(value)
                setLookupRequest(null)
                setBillError(null)
                setAbandonedOrder(null)
              }}
              onLookup={handleLookup}
              savedBills={savedBills}
              onQuickSelectBill={handleQuickSelectBill}
              lookup={{
                data: activeBill,
                isLoading: billLookup.isLoading,
                isError: billLookup.isError,
                error: billLookup.error,
                refetch: () => {
                  void billLookup.refetch()
                }
              }}
              disabled={submitting}
              error={billError}
            />
          ) : (
            <TravelBookingForm
              kind={travelKind}
              onKindChange={(nextKind) => {
                setTravelKind(nextKind)
                setFromFilterInput('')
                setToFilterInput('')
                setAppliedTravelFilter({ from: '', to: '' })
                setSelectedRoute(null)
                setSelectedSeats([])
                setTravelError(null)
                clearVoucher()
              }}
              fromFilter={fromFilterInput}
              toFilter={toFilterInput}
              onFromFilterChange={setFromFilterInput}
              onToFilterChange={setToFilterInput}
              onSwapLocations={() => {
                setFromFilterInput(toFilterInput)
                setToFilterInput(fromFilterInput)
                setAppliedTravelFilter({ from: toFilterInput, to: fromFilterInput })
              }}
              onSearch={() => {
                setSelectedRoute(null)
                setSelectedSeats([])
                clearVoucher()
                setAppliedTravelFilter({
                  from: fromFilterInput.trim(),
                  to: toFilterInput.trim()
                })
              }}
              routes={{
                data: travelRoutes.data,
                isLoading: travelRoutes.isLoading,
                isError: travelRoutes.isError,
                error: travelRoutes.error,
                refetch: () => {
                  void travelRoutes.refetch()
                }
              }}
              selectedRoute={selectedRoute}
              onSelectRoute={(route) => {
                setSelectedRoute(route)
                setSelectedSeats([])
                setTravelError(null)
                clearVoucher()
              }}
              occupiedSeats={travelSeatsQuery.data?.occupiedSeats ?? []}
              seatsLoading={travelSeatsQuery.isLoading}
              selectedSeats={selectedSeats}
              onToggleSeat={(seatCode) => {
                setTravelError(null)
                setSelectedSeats((prev) => {
                  const next = prev.includes(seatCode)
                    ? prev.filter((s) => s !== seatCode)
                    : prev.length < 4
                      ? [...prev, seatCode]
                      : prev
                  if (selectedVoucherCode && selectedRoute) {
                    if (next.length === 0) {
                      clearVoucher()
                    } else {
                      void runVoucherPreview(
                        selectedVoucherCode,
                        currentVoucherPaymentType,
                        (BigInt(selectedRoute.price) * BigInt(next.length)).toString()
                      )
                    }
                  }
                  return next
                })
              }}
              departDate={departDate}
              onDepartDateChange={(nextDate) => {
                setDepartDate(nextDate)
                setSelectedSeats([])
                setTravelError(null)
              }}
              passengerName={passengerName}
              onPassengerNameChange={(value) => {
                setPassengerName(value)
                setTravelError(null)
              }}
              passengerPhone={passengerPhone}
              onPassengerPhoneChange={(value) => {
                setPassengerPhone(value)
                setTravelError(null)
              }}
              disabled={submitting}
              error={travelError}
            />
          )}

          <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 text-xs text-muted-foreground shadow-xs">
            <ShieldCheck className="h-5 w-5 shrink-0 text-primary" />
            <span>
              Mọi thay đổi số dư được xác nhận trực tiếp bởi hệ thống thanh toán FinVault và cập nhật tức thì vào ví.
            </span>
          </div>
        </div>

        <div className="lg:col-span-5">
          <PaymentSummary
            balance={balance}
            amount={currentAmount}
            serviceName={serviceName}
            insufficient={insufficient}
            submitting={submitting}
            selectedVoucherCode={selectedVoucherCode}
            voucherDiscount={activeVoucherDiscount}
            finalAmount={activeFinalAmount}
            previewLoading={previewVoucherMutation.isPending}
            onOpenVoucherPicker={() => setVoucherModalOpen(true)}
            onClearVoucher={clearVoucher}
            onPay={handlePay}
          />
        </div>
      </div>

      {isTravel && <TravelMyTickets />}

      <VoucherPickerModal
        open={voucherModalOpen}
        onOpenChange={setVoucherModalOpen}
        paymentType={currentVoucherPaymentType}
        amount={currentAmount}
        selectedCode={selectedVoucherCode}
        onSelect={handleSelectVoucher}
      />

      {pinTravel && (
        <PinModal
          open
          onOpenChange={(open) => {
            if (!open && !paymentSubmittedRef.current) {
              setPinTravel(null)
              setActiveTravelBookingId(pinTravel.id)
            }
          }}
          title="Xác thực mã PIN đặt vé"
          description={`Xác nhận thanh toán ${formatVnd(pinTravel.finalAmount)} cho vé ${pinTravel.bookingCode} (${pinTravel.operator}).`}
          paymentId={pinTravel.paymentId}
          amount={pinTravel.finalAmount}
          onSuccess={(transactionToken) => {
            paymentSubmittedRef.current = true
            void handlePinTravelSuccess(transactionToken)
          }}
          onCancel={() => {
            setPinTravel(null)
            setActiveTravelBookingId(pinTravel.id)
          }}
          qrApproval={{
            label: `Đặt vé ${pinTravel.bookingCode} (${formatVnd(pinTravel.finalAmount)})`,
            onRemoteSettled: () => {
              paymentSubmittedRef.current = true
              const bookingId = pinTravel.id
              setPinTravel(null)
              setNotice(null)
              setActiveTravelBookingId(bookingId)
              void queryClient.invalidateQueries({ queryKey: walletKeys.me() })
              void queryClient.invalidateQueries({ queryKey: voucherKeys.all })
              void queryClient.invalidateQueries({ queryKey: utilitiesKeys.travel() })
            }
          }}
        />
      )}

      {pinOrder && (
        <PinModal
          open
          onOpenChange={(open) => {
            if (!open) handlePinCancel()
          }}
          title="Xác thực mã PIN thanh toán"
          description={`Xác nhận thanh toán ${formatVnd(pinOrder.finalAmount ?? pinOrder.amount)} cho ${pinOrder.type === 'TELCO_TOPUP' ? `số ${pinOrder.target}` : `hóa đơn ${pinOrder.target}`}.`}
          paymentId={pinOrder.paymentId}
          amount={pinOrder.finalAmount ?? pinOrder.amount}
          onSuccess={(transactionToken) => {
            // Mark first: PinModal closes itself right after onSuccess.
            paymentSubmittedRef.current = true
            void handlePinSuccess(transactionToken)
          }}
          onCancel={handlePinCancel}
          qrApproval={{
            label:
              pinOrder.type === 'TELCO_TOPUP'
                ? `Nạp ĐT ${pinOrder.target} (${formatVnd(pinOrder.finalAmount ?? pinOrder.amount)})`
                : `${billProviderLabel(pinOrder.providerCode)} - ${pinOrder.target} (${formatVnd(pinOrder.finalAmount ?? pinOrder.amount)})`,
            onRemoteSettled: () => {
              paymentSubmittedRef.current = true
              const orderId = pinOrder.orderId
              setPinOrder(null)
              setReauthOrder(null)
              setAbandonedOrder(null)
              setNotice(null)
              setActiveOrderId(orderId)
              void queryClient.invalidateQueries({ queryKey: walletKeys.me() })
              void queryClient.invalidateQueries({ queryKey: voucherKeys.all })
            }
          }}
        />
      )}
    </>
  )
}
