import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '@finvault/api-client'
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { BadgePercent, Clock3, Droplets, ReceiptText, Search, Smartphone, Ticket, Train, Wifi, X, Zap } from 'lucide-react-native'
import type { ScaffoldNavigation } from '../../lib/featureScaffold'
import { Button } from '../../components/Button'
import { PinPad } from '../auth/PinPad'
import { VoucherPickerModal, type SelectedVoucherInfo } from '../voucher'
import { TravelBookingSection } from './TravelBookingSection'
import { PreviewCard, PreviewLayout, PreviewRows } from '../../components/PreviewLayout'
import { PreviewResult } from '../../components/PreviewResult'
import { PreviewScenario } from '../../components/PreviewScenario'
import { Screen } from '../../components/Screen'
import { ScreenHeader } from '../../components/ScreenHeader'
import { TextField } from '../../components/TextField'
import { api } from '../../lib/api'
import { formatVnd } from '../../lib/money'
import { featureStyles as s } from '../../theme/featureStyles'
import { colors, radii, sizes, spacing, typography } from '../../theme/tokens'
import type { UtilityOrderDto } from './utility.schema'
import { lookupBill, confirmUtilityPayment, reconcileUtilityPayment } from './utilities.adapter'
import { useUtilitiesPreview } from './useUtilitiesPreview'
import type { UtilitiesView } from './types'
import { normalizeVndAmount, useUtilityOrder } from './useUtilityOrder'
import {
  BILL_PROVIDERS,
  formatUtilityTimestamp,
  formatUtilityDiscount,
  getUtilityResultPresentation,
  isValidVietnamesePhone,
  normalizeVietnamesePhone,
  TOPUP_DENOMINATIONS,
  utilityErrorMessage,
} from './utilities.presentation'
import {
  loadMobileRecentPhones,
  loadMobileSavedBills,
  saveMobileRecentPhone,
  saveMobileSavedBill,
  type MobileSavedBill,
} from './recentStorage'

export type UtilitiesScreenProps = {
  view: UtilitiesView
  origin?: 'telco' | 'bill'
  ownerId?: string
  accountPhone?: string
  accountName?: string
  orderId?: string
  onOpenOrderResult?: (orderId: string) => void
  onOpenHome?: () => void
  onRetry?: (order: UtilityOrderDto) => void
} & ScaffoldNavigation

export function UtilitiesScreen({ view, origin, ownerId, accountPhone, accountName, orderId, onOpenOrderResult, onOpenHome, onRetry, ...navigation }: UtilitiesScreenProps) {
  if (ownerId && view === 'result') {
    return <LiveUtilityResultScreen ownerId={ownerId} orderId={orderId} onOpenHome={onOpenHome} onRetry={onRetry} {...navigation} />
  }
  if (ownerId && view !== 'result') {
    return <LiveUtilitiesFormScreen view={view} ownerId={ownerId} accountPhone={accountPhone} accountName={accountName} onOpenOrderResult={onOpenOrderResult} onOpenHome={onOpenHome} {...navigation} />
  }
  return <PreviewUtilitiesScreen view={view === 'travel' ? 'phone' : view} origin={origin} {...navigation} />
}

function PreviewUtilitiesScreen({ view, origin, ...navigation }: {
  view: UtilitiesView
  origin?: 'telco' | 'bill'
} & ScaffoldNavigation) {
  const model = useUtilitiesPreview(view, origin)
  return <PreviewLayout model={model} navigation={navigation} showActions title={view === 'result' ? 'Kết quả tiện ích' : 'Tiện ích'} operation={view !== 'result'} actionLabel={view === 'bill' ? `Thanh toán ${model.ui.billAmount} và nhập PIN` : 'Thanh toán và nhập PIN'} actionDisabled={view === 'phone' ? Boolean(model.draft.phoneState && model.draft.phoneState !== 'ready') : Boolean(model.draft.billState && model.draft.billState !== 'due')} headerRight={view !== 'result' ? <Text style={s.caption}>Ví: {model.ui.available}</Text> : undefined} scenarios={[
    { field: 'phoneState', label: 'Nạp điện thoại', options: model.ui.phoneStates }, { field: 'billState', label: 'Hóa đơn', options: model.ui.billStates }, { field: 'resultVariant', label: 'Kết quả', options: model.ui.results },
  ]}>
    {view !== 'result' ? <View style={styles.tabs}>{[{ value: 'phone', label: 'Nạp điện thoại', icon: Smartphone }, { value: 'bill', label: 'Hóa đơn', icon: ReceiptText }].map((tab) => <Pressable key={tab.value} accessibilityRole="button" accessibilityState={{ selected: view === tab.value }} onPress={() => navigation.actions?.find((action) => action.label === tab.label)?.onPress()} style={[styles.tab, view === tab.value && styles.activeTab]}><tab.icon size={16} color={view === tab.value ? colors.primary : colors.textMuted} /><Text style={view === tab.value ? s.strong : s.muted}>{tab.label}</Text></Pressable>)}</View> : null}
    {view === 'phone' ? <PhonePreviewFrame model={model} /> : view === 'bill' ? <BillPreviewFrame model={model} /> : <PreviewResult model={model} variants={model.ui.results} />}
  </PreviewLayout>
}

type PreviewModel = ReturnType<typeof useUtilitiesPreview>

function PhonePreviewFrame({ model }: { model: PreviewModel }) {
  const amount = model.draft.amount ?? model.ui.initial.amount
  const price = model.ui.prices.find((item) => item.value === amount)
  const carrier = model.draft.carrier ?? 'viettel'
  return <>
    <PreviewCard><View style={s.row}><Text style={s.caption}>SỐ ĐIỆN THOẠI NẠP</Text><Text style={s.badge}>Nhà mạng mô phỏng</Text></View><View style={styles.input}><Smartphone size={18} color={colors.textMuted} /><TextInput accessibilityLabel="Số điện thoại nạp" value={model.draft.phone ?? model.ui.initial.phone} onChangeText={(value) => model.setField('phone', value)} keyboardType="phone-pad" style={styles.textInput} /></View><Text style={s.caption}>Hỗ trợ dạng 09… hoặc +84…</Text></PreviewCard>
    <PreviewScenario model={model} variants={model.ui.phoneStates} field="phoneState" />
    <Text style={styles.sectionLabel}>NHÀ MẠNG VIỄN THÔNG</Text>
    <View style={styles.tiles}>{model.ui.carriers.map((item) => <Pressable key={item.value} accessibilityRole="button" accessibilityState={{ selected: carrier === item.value }} onPress={() => model.setField('carrier', item.value)} style={[styles.tile, carrier === item.value && styles.selected]}><Text style={s.strong}>{item.label}</Text><Text style={styles.tiny}>Chiết khấu 3%</Text></Pressable>)}</View>
    <View style={s.row}><Text style={styles.sectionLabel}>CHỌN MỆNH GIÁ NẠP</Text><Text style={s.badge}>Nạp trực tiếp</Text></View>
    <View style={styles.tiles}>{model.ui.prices.map((item) => <Pressable key={item.value} accessibilityRole="button" accessibilityState={{ selected: amount === item.value }} onPress={() => model.setField('amount', item.value)} style={[styles.tile, amount === item.value && styles.selected]}><Text style={styles.tiny}>Mệnh giá</Text><Text style={styles.tileAmount}>{item.label}</Text><Text style={styles.tiny}>Trả: {item.paidLabel}</Text></Pressable>)}</View>
    <View style={s.source}><BadgePercent size={20} color={colors.primary} /><Text style={s.caption}>Chiết khấu 3% (giả lập)</Text></View>
    {price ? <PreviewCard title="Tóm tắt thanh toán"><PreviewRows rows={[{ label: 'Số dư ví', value: model.ui.available }, { label: 'Mệnh giá nạp vào điện thoại', value: price.label }, { label: 'Số tiền thực trả ví', value: price.paidLabel }]} /></PreviewCard> : null}
  </>
}

function BillPreviewFrame({ model }: { model: PreviewModel }) {
  const shown = model.draft.billPreview !== 'hidden'
  const due = (model.draft.billState ?? 'due') === 'due'
  const provider = model.draft.provider ?? 'EVN'
  return <>
    <Text style={styles.sectionLabel}>LOẠI DỊCH VỤ HÓA ĐƠN</Text>
    <View style={styles.tiles}>{model.ui.providers.map((item, index) => { const Icon = [Zap, Droplets, Wifi][index]; return <Pressable key={item.value} accessibilityRole="button" accessibilityState={{ selected: provider === item.value }} onPress={() => { model.setField('provider', item.value); model.setField('billPreview', 'hidden') }} style={[styles.tile, provider === item.value && styles.selected]}><Icon size={22} color={colors.primary} /><Text style={s.strong}>{item.label}</Text><Text style={styles.tiny}>Mô phỏng</Text></Pressable> })}</View>
    <PreviewCard><Text style={styles.sectionLabel}>MÃ KHÁCH HÀNG / HỢP ĐỒNG</Text><View style={styles.input}><ReceiptText size={18} color={colors.textMuted} /><TextInput accessibilityLabel="Mã khách hàng" value={model.draft.customerCode ?? model.ui.initial.customerCode} onChangeText={(value) => model.setField('customerCode', value)} style={styles.textInput} /></View><Button label="Tra cứu hóa đơn" variant="secondary" onPress={() => { model.setField('provider', 'EVN'); model.setField('billPreview', 'shown') }} /></PreviewCard>
    {shown ? <><PreviewScenario model={model} variants={model.ui.billStates} field="billState" />{due ? <PreviewCard><View style={s.row}><View style={s.row}><Search size={16} color={colors.primary} /><Text style={s.section}>Thông tin hóa đơn</Text></View><Text style={s.badge}>Chờ thanh toán</Text></View><PreviewRows rows={model.ui.billRows.filter((row) => !row.label.includes('Số tiền'))} /><View style={s.divider} /><Text style={s.caption}>Số tiền cần thanh toán</Text><Text style={s.amount}>{model.ui.billAmount}</Text><Text style={s.caption}>Phí: 0 ₫ · Dữ liệu mô phỏng</Text></PreviewCard> : null}</> : null}
  </>
}

function LiveUtilitiesFormScreen({ view, ownerId, accountPhone, accountName, onOpenOrderResult, onOpenHome, ...navigation }: {
  view: Exclude<UtilitiesView, 'result'>
  ownerId: string
  accountPhone?: string
  accountName?: string
  onOpenOrderResult?: (orderId: string) => void
  onOpenHome?: () => void
} & ScaffoldNavigation) {
  const defaultPhone = accountPhone?.trim() ?? ''
  const [phone, setPhone] = useState(defaultPhone)
  const phoneEditedRef = useRef(false)
  const [amount, setAmount] = useState<string>(TOPUP_DENOMINATIONS[0])
  const [selectedVoucher, setSelectedVoucher] = useState<SelectedVoucherInfo | null>(null)
  const [voucherModalOpen, setVoucherModalOpen] = useState(false)
  const [recentPhones, setRecentPhones] = useState<string[]>([])
  const [savedBills, setSavedBills] = useState<MobileSavedBill[]>([])

  useEffect(() => {
    let active = true
    void Promise.all([loadMobileRecentPhones(ownerId), loadMobileSavedBills(ownerId)]).then(
      ([phones, bills]) => {
        if (!active) return
        setRecentPhones(phones)
        setSavedBills(bills)
      }
    )
    return () => {
      active = false
    }
  }, [ownerId])
  const [provider, setProvider] = useState<string>(BILL_PROVIDERS[0].code)
  const [customerCode, setCustomerCode] = useState('')
  const [bill, setBill] = useState<Awaited<ReturnType<typeof lookupBill>> | null>(null)
  const [billExample, setBillExample] = useState<'no-debt' | 'already-paid' | null>(null)
  const [pendingPayment, setPendingPayment] = useState<PendingUtilityPayment | null>(null)
  const [amountConfirmed, setAmountConfirmed] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  const [pin, setPin] = useState('')
  const [confirmationState, setConfirmationState] = useState<'ready' | 'verifying' | 'processing'>('ready')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [lookupBusy, setLookupBusy] = useState(false)
  const intentSequence = useRef(0)
  const busyRef = useRef(false)
  const mounted = useRef(true)
  const openedResultOrder = useRef<string | null>(null)
  const utility = useUtilityOrder(ownerId)
  const normalizedPhone = normalizeVietnamesePhone(phone)
  const amountString = view === 'bill' ? bill?.amount ?? '' : amount

  useEffect(() => {
    if (!phoneEditedRef.current && defaultPhone) {
      setPhone(defaultPhone)
    }
  }, [defaultPhone])

  useEffect(() => () => {
    mounted.current = false
    setPin('')
  }, [])

  const resetIntent = () => {
    intentSequence.current += 1
  }

  const lookup = useCallback(async () => {
    if (lookupBusy || !provider || customerCode.trim().length < 2) return
    setLookupBusy(true)
    setError('')
    setBill(null)
    setBillExample(null)
    try {
      const result = await lookupBill(provider, customerCode.trim())
      if (mounted.current) setBill(result)
    } catch (caught) {
      if (mounted.current) setError(utilityErrorMessage(caught))
    } finally {
      if (mounted.current) setLookupBusy(false)
    }
  }, [customerCode, lookupBusy, provider])

  const createOrder = useCallback(async () => {
    if (busyRef.current || pendingPayment) return
    if (view === 'phone' && !normalizedPhone) {
      setError(utilityErrorMessage({ code: 'INVALID_PHONE' }))
      return
    }
    if (view === 'bill' && !bill) {
      setError('Hãy tra cứu hóa đơn để lấy số tiền từ máy chủ trước khi thanh toán.')
      return
    }
    const formAmount = amountString
    if (!/^[1-9]\d*$/.test(formAmount)) {
      setError(utilityErrorMessage({ code: 'INVALID_AMOUNT' }))
      return
    }

    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      const intentId = String(intentSequence.current)
      const voucherCode = selectedVoucher?.code
      const order = view === 'phone'
        ? await utility.createOrder({
          intentId,
          formAmount,
          kind: 'topup',
          payload: { phone: normalizedPhone, amount: formAmount, ...(voucherCode ? { voucherCode } : {}) },
        })
        : await utility.createOrder({
          intentId,
          formAmount,
          kind: 'bill',
          payload: { provider, customerCode: bill?.customerCode ?? '', amount: formAmount, ...(voucherCode ? { voucherCode } : {}) },
        })
      if (!order.paymentId) throw new Error('PAYMENT_ID_REQUIRED')
      const expectedPayAmount = selectedVoucher?.preview.finalAmount
        ? normalizeVndAmount(selectedVoucher.preview.finalAmount)
        : formAmount
      const payment = await utility.getPaymentAmount(order, expectedPayAmount || formAmount)
      if (!payment.amount || !/^[1-9]\d*$/.test(payment.amount)) {
        throw new Error('INVALID_PAYMENT_AMOUNT')
      }
      if (!mounted.current) return
      setPendingPayment({ order, paymentAmount: payment.amount, mismatch: payment.mismatched })
      setAmountConfirmed(!payment.mismatched)
      setConfirmationState('ready')
      setPinOpen(false)
      setPin('')
      resetIntent()
    } catch (caught) {
      if (mounted.current) setError(utilityErrorMessage(caught))
    } finally {
      busyRef.current = false
      if (mounted.current) setBusy(false)
    }
  }, [amountString, bill, normalizedPhone, pendingPayment, provider, selectedVoucher, utility, view])

  const openOrderResult = useCallback((targetOrderId: string) => {
    if (!onOpenOrderResult || openedResultOrder.current === targetOrderId) return
    openedResultOrder.current = targetOrderId
    onOpenOrderResult(targetOrderId)
  }, [onOpenOrderResult])

  const checkConfirmation = useCallback(async () => {
    if (busyRef.current || !pendingPayment?.order.paymentId) return
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      const outcome = await reconcileUtilityPayment({
        orderId: pendingPayment.order.orderId,
        paymentId: pendingPayment.order.paymentId,
      })
      if (outcome.status === 'unknown') {
        setConfirmationState('verifying')
        setError(utilityErrorMessage(outcome.error))
        return
      }
      setConfirmationState('processing')
      openOrderResult(pendingPayment.order.orderId)
    } catch (caught) {
      if (mounted.current) {
        setConfirmationState('verifying')
        setError(utilityErrorMessage(caught))
      }
    } finally {
      busyRef.current = false
      if (mounted.current) setBusy(false)
    }
  }, [openOrderResult, pendingPayment])

  const submitPin = useCallback(async (submittedPin?: string) => {
    const activePin = submittedPin ?? pin
    if (busyRef.current || !pendingPayment || !amountConfirmed || confirmationState !== 'ready') return
    if (!/^\d{6}$/.test(activePin)) {
      setError('Mã PIN phải gồm đúng 6 chữ số.')
      return
    }
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      if (!pendingPayment.order.paymentId) throw new Error('PAYMENT_ID_REQUIRED')
      const outcome = await confirmUtilityPayment({
        orderId: pendingPayment.order.orderId,
        paymentId: pendingPayment.order.paymentId,
        pin: activePin,
        amount: pendingPayment.paymentAmount,
      })
      if (outcome.status === 'unknown') {
        setConfirmationState('verifying')
        setPinOpen(false)
        setError(utilityErrorMessage(outcome.error))
        return
      }
      setConfirmationState('processing')
      setPinOpen(false)
      if (pendingPayment.order.type === 'TELCO_TOPUP') {
        void saveMobileRecentPhone(ownerId, pendingPayment.order.target).then((next) => {
          if (mounted.current) setRecentPhones(next)
        })
      } else if (pendingPayment.order.providerCode) {
        void saveMobileSavedBill(ownerId, {
          provider: pendingPayment.order.providerCode,
          customerCode: pendingPayment.order.target,
        }).then((next) => {
          if (mounted.current) setSavedBills(next)
        })
      }
      openOrderResult(pendingPayment.order.orderId)
    } catch (caught) {
      if (mounted.current) {
        const code = caught && typeof caught === 'object' && 'code' in caught && typeof caught.code === 'string'
          ? caught.code
          : ''
        const mayReenterPin =
          ['PIN_INVALID', 'INVALID_PIN', 'PIN_LOCKED', 'TXN_TOKEN_EXPIRED', 'TRANSACTION_TOKEN_EXPIRED'].includes(code) ||
          (caught instanceof ApiError && (caught.isNetwork || caught.isTimeout || caught.status >= 500))
        setConfirmationState(mayReenterPin ? 'ready' : 'processing')
        if (!mayReenterPin) setPinOpen(false)
        setError(utilityErrorMessage(caught))
      }
    } finally {
      busyRef.current = false
      if (mounted.current) {
        setPin('')
        setBusy(false)
      }
    }
  }, [amountConfirmed, confirmationState, openOrderResult, pendingPayment, pin])

  const switchTab = (nextView: 'phone' | 'bill' | 'travel') => {
    if (pendingPayment || busy) return
    setSelectedVoucher(null)
    const label = nextView === 'phone' ? 'Nạp điện thoại' : nextView === 'bill' ? 'Hóa đơn' : 'Đặt vé'
    navigation.actions?.find((action) => action.label === label)?.onPress()
  }

  const title = view === 'phone' ? 'Nạp điện thoại' : view === 'bill' ? 'Thanh toán hóa đơn' : 'Đặt vé'
  const effectiveDisplayAmount = selectedVoucher?.preview.finalAmount
    ? normalizeVndAmount(selectedVoucher.preview.finalAmount)
    : amountString
  const footerAction = view === 'travel'
    ? null
    : pendingPayment
      ? confirmationState !== 'ready'
        ? <Button label="Kiểm tra lại kết quả" variant="secondary" loading={busy} loadingLabel="Đang kiểm tra…" disabled={busy} onPress={() => void checkConfirmation()} />
        : amountConfirmed
          ? pinOpen
            ? <Button label="Xác nhận thanh toán" loading={busy} loadingLabel="Đang xác nhận…" disabled={!/^\d{6}$/.test(pin)} onPress={() => void submitPin()} />
            : <Button label={`Thanh toán ${formatVnd(pendingPayment.paymentAmount)} và nhập PIN`} disabled={busy} onPress={() => { setError(''); setPinOpen(true) }} />
          : <Button label={`Xác nhận số tiền ${formatVnd(pendingPayment.paymentAmount)}`} disabled={busy} onPress={() => { setAmountConfirmed(true); setError('') }} />
      : view === 'bill'
        ? bill
          ? <Button label={`Thanh toán ${formatVnd(effectiveDisplayAmount || bill.amount)} và nhập PIN`} loading={busy} loadingLabel="Đang tạo đơn…" disabled={busy} onPress={() => void createOrder()} />
          : <Button label="Tra cứu hóa đơn" loading={lookupBusy} loadingLabel="Đang tra cứu…" disabled={lookupBusy || busy || customerCode.trim().length < 2} onPress={() => void lookup()} />
        : <Button label="Thanh toán và nhập PIN" loading={busy} loadingLabel="Đang tạo đơn…" disabled={busy || !normalizedPhone || !TOPUP_DENOMINATIONS.some((item) => item === amount)} onPress={() => void createOrder()} />

  return (
    <Screen
      header={<ScreenHeader title={title} onBack={navigation.onBack} centered={Boolean(navigation.onBack)} />}
      contentContainerStyle={styles.liveContent}
      footer={footerAction ? <View style={styles.liveFooter}>{footerAction}</View> : undefined}
      testID={`utilities-${view}-live`}
    >
      <View style={styles.tabs}>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: view === 'phone', disabled: Boolean(pendingPayment || busy) }} disabled={Boolean(pendingPayment || busy)} onPress={() => switchTab('phone')} style={[styles.tab, view === 'phone' && styles.activeTab]}>
          <Smartphone size={16} color={view === 'phone' ? colors.primary : colors.textMuted} />
          <Text style={view === 'phone' ? styles.activeTabText : styles.tabText}>Nạp ĐT</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: view === 'bill', disabled: Boolean(pendingPayment || busy) }} disabled={Boolean(pendingPayment || busy)} onPress={() => switchTab('bill')} style={[styles.tab, view === 'bill' && styles.activeTab]}>
          <ReceiptText size={16} color={view === 'bill' ? colors.primary : colors.textMuted} />
          <Text style={view === 'bill' ? styles.activeTabText : styles.tabText}>Hóa đơn</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: view === 'travel', disabled: Boolean(pendingPayment || busy) }} disabled={Boolean(pendingPayment || busy)} onPress={() => switchTab('travel')} style={[styles.tab, view === 'travel' && styles.activeTab]}>
          <Train size={16} color={view === 'travel' ? colors.primary : colors.textMuted} />
          <Text style={view === 'travel' ? styles.activeTabText : styles.tabText}>Đặt vé</Text>
        </Pressable>
      </View>

      {view === 'travel' ? (
        <TravelBookingSection ownerId={ownerId} accountPhone={accountPhone} accountName={accountName} onOpenHome={onOpenHome} />
      ) : view === 'phone' ? (
        <>
          <View style={s.source}>
            <Smartphone size={20} color={colors.primary} />
            <View style={s.grow}>
              <Text style={s.caption}>Nguồn trích ví · Ví FinVault</Text>
              <Text style={s.strong}>Ví cá nhân đang hoạt động</Text>
            </View>
            <Text style={s.badge}>Ví cá nhân</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Số điện thoại nạp</Text>
            <TextField
              label="Số di động Việt Nam"
              accessibilityLabel="Số điện thoại nạp"
              disabled={Boolean(pendingPayment || busy)}
              keyboardType="phone-pad"
              onChangeText={(value) => { phoneEditedRef.current = true; setPhone(value); setError(''); resetIntent() }}
              placeholder="Nhập số dạng 0… hoặc +84…"
              value={phone}
              error={
                phone.length > 0 && !isValidVietnamesePhone(phone)
                  ? 'Số điện thoại không hợp lệ. Nhập số di động Việt Nam dạng 0… hoặc +84…'
                  : undefined
              }
            />
            {recentPhones.length > 0 && !pendingPayment ? (
              <View style={styles.sampleActions}>
                {recentPhones.map((saved) => (
                  <Pressable
                    key={saved}
                    accessibilityRole="button"
                    onPress={() => {
                      phoneEditedRef.current = true
                      setPhone(saved)
                      setError('')
                      resetIntent()
                    }}
                    style={[styles.sampleButton, phone === saved && styles.selected]}
                  >
                    <Text style={styles.sampleText}>{saved}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>

          <View style={styles.card}>
            <View style={s.row}>
              <Text style={styles.sectionTitle}>Chọn mệnh giá nạp</Text>
              <Text style={s.badge}>Nạp trực tiếp</Text>
            </View>
            <View style={styles.tiles}>
              {TOPUP_DENOMINATIONS.map((item) => (
                <Pressable
                  key={item}
                  accessibilityRole="button"
                  accessibilityState={{ selected: amount === item, disabled: Boolean(pendingPayment || busy) }}
                  disabled={Boolean(pendingPayment || busy)}
                  onPress={() => { setAmount(item); setSelectedVoucher(null); setError(''); resetIntent() }}
                  style={[styles.denomination, amount === item && styles.selected]}
                >
                  <Text style={amount === item ? styles.activeDenominationText : styles.denominationText}>{formatVnd(item)}</Text>
                </Pressable>
              ))}
            </View>
            {!pendingPayment ? (
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => setVoucherModalOpen(true)}
                style={styles.voucherRow}
              >
                <View style={styles.row}>
                  <Ticket size={17} color={colors.primary} />
                  <Text style={styles.voucherText}>
                    {selectedVoucher
                      ? `Mã ${selectedVoucher.code} · Giảm ${formatVnd(selectedVoucher.preview.discountAmount.replace(/\.00$/, ''))}`
                      : 'Chọn mã ưu đãi / Voucher'}
                  </Text>
                </View>
                <Text style={styles.voucherAction}>{selectedVoucher ? 'Đổi' : 'Chọn'}</Text>
              </Pressable>
            ) : null}
            <View style={styles.note}>
              <BadgePercent size={18} color={colors.primary} />
              <Text style={styles.hint}>Chiết khấu và số tiền thanh toán chỉ hiển thị sau khi máy chủ tạo đơn.</Text>
            </View>
            {pendingPayment ? <OrderPaymentSummary pending={pendingPayment} /> : null}
          </View>
        </>
      ) : (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Thanh toán hóa đơn sinh hoạt</Text>
          <View style={styles.tiles}>
            {BILL_PROVIDERS.map((item) => {
              const Icon = item.code === 'EVN' ? Zap : item.code === 'WATER' ? Droplets : Wifi
              return (
                <Pressable
                  key={item.code}
                  accessibilityRole="button"
                  accessibilityState={{ selected: provider === item.code, disabled: Boolean(pendingPayment || busy) }}
                  disabled={Boolean(pendingPayment || busy)}
                  onPress={() => { setProvider(item.code); setBill(null); setBillExample(null); setError(''); resetIntent() }}
                  style={[styles.provider, provider === item.code && styles.selected]}
                >
                  <Icon size={20} color={colors.primary} />
                  <Text style={styles.denominationText}>{item.name}</Text>
                </Pressable>
              )
            })}
          </View>
          <Text style={styles.fieldLabel}>Mã khách hàng / hợp đồng</Text>
          {savedBills.length > 0 && !pendingPayment ? (
            <View style={styles.sampleActions}>
              {savedBills.map((item) => {
                const active = provider === item.provider && customerCode.trim().toUpperCase() === item.customerCode
                return (
                  <Pressable
                    key={`${item.provider}:${item.customerCode}`}
                    accessibilityRole="button"
                    disabled={Boolean(pendingPayment || busy || lookupBusy)}
                    onPress={() => {
                      setProvider(item.provider)
                      setCustomerCode(item.customerCode)
                      setBill(null)
                      setBillExample(null)
                      setError('')
                      resetIntent()
                    }}
                    style={[styles.sampleButton, active && styles.selected]}
                  >
                    <Text style={styles.sampleText}>
                      {item.customerCode} · {item.provider}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          ) : null}
          <View style={styles.input}>
            <ReceiptText size={18} color={colors.textMuted} />
            <TextInput
              accessibilityLabel="Mã khách hàng"
              autoCapitalize="characters"
              editable={!pendingPayment && !busy}
              onChangeText={(value) => { setCustomerCode(value.toUpperCase()); setBill(null); setBillExample(null); setError(''); resetIntent() }}
              placeholder={provider === 'EVN' ? 'Ví dụ: EVN0001' : provider === 'WATER' ? 'Ví dụ: WATER0001' : 'Ví dụ: NET0001'}
              style={styles.textInput}
              value={customerCode}
            />
          </View>
          {!pendingPayment ? (
            <Pressable
              accessibilityRole="button"
              disabled={Boolean(pendingPayment || busy)}
              onPress={() => {
                const sampleCode = provider === 'EVN' ? 'EVN0001' : provider === 'WATER' ? 'WATER0001' : 'NET0001'
                setCustomerCode(sampleCode)
                setBill(null)
                setBillExample(null)
                setError('')
                resetIntent()
              }}
              style={styles.sampleButton}
            >
              <Text style={styles.sampleText}>
                Điền mã mẫu ({provider === 'EVN' ? 'EVN0001' : provider === 'WATER' ? 'WATER0001' : 'NET0001'})
              </Text>
            </Pressable>
          ) : null}
          {!pendingPayment ? <Button label="Tra cứu hóa đơn" variant="secondary" loading={lookupBusy} loadingLabel="Đang tra cứu…" disabled={lookupBusy || customerCode.trim().length < 2} onPress={() => void lookup()} /> : null}
          {bill ? (
            <>
              <BillLookupSummary bill={bill} />
              {!pendingPayment ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => setVoucherModalOpen(true)}
                  style={styles.voucherRow}
                >
                  <View style={styles.row}>
                    <Ticket size={17} color={colors.primary} />
                    <Text style={styles.voucherText}>
                      {selectedVoucher
                        ? `Mã ${selectedVoucher.code} · Giảm ${formatVnd(selectedVoucher.preview.discountAmount.replace(/\.00$/, ''))}`
                        : 'Chọn mã ưu đãi / Voucher'}
                    </Text>
                  </View>
                  <Text style={styles.voucherAction}>{selectedVoucher ? 'Đổi' : 'Chọn'}</Text>
                </Pressable>
              ) : null}
            </>
          ) : null}
          {pendingPayment ? <OrderPaymentSummary pending={pendingPayment} /> : null}
        </View>
      )}

      {confirmationState === 'verifying' ? (
        <Text style={styles.warning}>Đang xác minh kết quả. Không nhập lại PIN hoặc tạo đơn mới; chỉ kiểm tra trạng thái.</Text>
      ) : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {pendingPayment && confirmationState === 'ready' ? (
        <Button
          label="Kiểm tra trạng thái đơn"
          variant="secondary"
          disabled={busy}
          onPress={() => onOpenOrderResult?.(pendingPayment.order.orderId)}
        />
      ) : null}
      <Text style={styles.disclaimer}>FinVault — Ví điện tử cá nhân &amp; thanh toán số.</Text>

      {view !== 'travel' ? (
        <VoucherPickerModal
          visible={voucherModalOpen}
          paymentType={view === 'phone' ? 'PHONE_TOPUP' : 'BILL_PAYMENT'}
          amount={amountString}
          selectedCode={selectedVoucher?.code ?? null}
          onSelect={(info) => { setSelectedVoucher(info); resetIntent() }}
          onClear={() => { setSelectedVoucher(null); resetIntent() }}
          onClose={() => setVoucherModalOpen(false)}
        />
      ) : null}

      <Modal visible={pinOpen && Boolean(pendingPayment)} transparent animationType="slide" onRequestClose={() => { if (!busy) { setPinOpen(false); setPin('') } }}>
        <View style={styles.modalBackdrop}>
          <View style={styles.pinSheet}>
            <View style={styles.pinHandle} />
            <View style={s.row}>
              <View style={s.grow}>
                <Text accessibilityRole="header" style={s.section}>Xác thực mã PIN</Text>
                <Text style={s.caption}>Bảo mật giao dịch FinVault</Text>
              </View>
              {!busy ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Hủy" onPress={() => { setPinOpen(false); setPin('') }} style={styles.pinClose}>
                  <X size={18} color={colors.text} />
                </Pressable>
              ) : null}
            </View>
            {pendingPayment ? (
              <View style={styles.pinSummaryCard}>
                <View style={s.row}>
                  <Text style={s.caption}>Loại giao dịch</Text>
                  <Text style={s.badge}>{view === 'phone' ? 'Nạp điện thoại' : 'Thanh toán hóa đơn'}</Text>
                </View>
                <View style={s.row}>
                  <Text style={s.caption}>{view === 'phone' ? 'Số điện thoại' : 'Mã khách hàng'}</Text>
                  <Text style={s.strong}>{view === 'phone' ? (normalizedPhone ?? phone) : customerCode.trim()}</Text>
                </View>
                <View style={styles.pinDivider} />
                <View style={s.row}>
                  <Text style={s.strong}>Số tiền</Text>
                  <Text style={styles.pinAmount}>{formatVnd(pendingPayment.paymentAmount)}</Text>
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
              onContinue={(submittedPin) => void submitPin(submittedPin)}
            />
          </View>
        </View>
      </Modal>
    </Screen>
  )
}

type PendingUtilityPayment = {
  order: UtilityOrderDto
  paymentAmount: string
  mismatch: boolean
}

function OrderPaymentSummary({ pending }: { pending: PendingUtilityPayment }) {
  return (
    <View style={styles.summaryCard}>
      <Text style={styles.summaryTitle}>Xác nhận thanh toán</Text>
      <SummaryRow label="Mã đơn tiện ích" value={pending.order.orderId} />
      <SummaryRow label="Mệnh giá / hóa đơn" value={formatVnd(pending.order.amount.replace(/\.00$/, ''))} />
      {pending.order.voucherCode ? <SummaryRow label="Mã ưu đãi" value={pending.order.voucherCode} /> : null}
      <SummaryRow label="Chiết khấu từ máy chủ" value={formatUtilityDiscount(pending.order)} />
      <SummaryRow label="Số tiền Payment yêu cầu" value={formatVnd(pending.paymentAmount)} strong />
      {pending.mismatch ? (
        <Text style={styles.warning}>
          Số tiền Payment khác số tiền trên form. Hãy xác nhận lại số tiền phía trên trước khi nhập PIN.
        </Text>
      ) : null}
    </View>
  )
}

function BillLookupSummary({ bill }: { bill: Awaited<ReturnType<typeof lookupBill>> }) {
  return (
    <View style={styles.summaryCard}>
      <View style={styles.row}>
        <Search size={17} color={colors.primary} />
        <Text style={styles.summaryTitle}>Thông tin hóa đơn</Text>
      </View>
      <SummaryRow label="Nhà cung cấp" value={bill.provider} />
      <SummaryRow label="Mã khách hàng" value={bill.customerCode} />
      <SummaryRow label="Khách hàng" value={bill.customerName || 'Chưa có thông tin'} />
      <SummaryRow label="Kỳ hóa đơn" value={bill.period || 'Chưa có thông tin'} />
      <SummaryRow label="Số tiền cần thanh toán" value={formatVnd(bill.amount)} strong />
    </View>
  )
}

function SummaryRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.summaryRow}>
      <Text style={styles.hint}>{label}</Text>
      <Text selectable style={strong ? styles.summaryValueStrong : styles.summaryValue}>{value}</Text>
    </View>
  )
}

function LiveUtilityResultScreen({ ownerId, orderId, onOpenHome, onRetry, ...navigation }: {
  ownerId: string
  orderId?: string
  onOpenHome?: () => void
  onRetry?: (order: UtilityOrderDto) => void
} & ScaffoldNavigation) {
  const { order, poll, refreshOrder } = useUtilityOrder(ownerId)
  const [pollErrorState, setPollErrorState] = useState<{ orderId: string; message: string } | null>(null)
  const [paymentLookup, setPaymentLookup] = useState<{ paymentId: string; amount: string; error: string } | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const active = useRef(true)
  const presentation = getUtilityResultPresentation(order)
  const pollError = !orderId
    ? 'Thiếu mã đơn tiện ích để kiểm tra trạng thái.'
    : pollErrorState?.orderId === orderId
      ? pollErrorState.message
      : ''
  const currentPaymentLookup = order?.paymentId && paymentLookup?.paymentId === order.paymentId
    ? paymentLookup
    : null
  const paymentLoading = Boolean(order?.paymentId && !currentPaymentLookup)
  const paymentAmount = currentPaymentLookup?.amount ?? ''
  const paymentError = currentPaymentLookup?.error ?? ''

  useEffect(() => {
    active.current = true
    if (!orderId) return () => { active.current = false }
    const stop = poll(orderId, (caught) => {
      if (active.current) setPollErrorState({ orderId, message: utilityErrorMessage(caught) })
    })
    return () => {
      active.current = false
      stop()
    }
  }, [orderId, poll])

  useEffect(() => {
    const paymentId = order?.paymentId
    if (!paymentId) return
    let activePayment = true
    void api.payments.getById(paymentId).then((payment) => {
      if (activePayment) setPaymentLookup({ paymentId, amount: payment.amount, error: '' })
    }).catch((caught: unknown) => {
      if (activePayment) setPaymentLookup({ paymentId, amount: '', error: utilityErrorMessage(caught) })
    })
    return () => { activePayment = false }
  }, [order?.paymentId])

  const refresh = async () => {
    if (!orderId || refreshing) return
    setRefreshing(true)
    setPollErrorState(null)
    try {
      await refreshOrder(orderId)
    } catch (caught) {
      if (active.current) setPollErrorState({ orderId, message: utilityErrorMessage(caught) })
    } finally {
      if (active.current) setRefreshing(false)
    }
  }

  const exitActions = navigation.actions?.filter((item) => item.label.includes('Về Ví') || item.label.includes('Lịch sử')) ?? []
  const home = onOpenHome ?? exitActions[0]?.onPress ?? navigation.onBack
  const resultTime = order ? formatUtilityTimestamp(order.createdAt) : ''
  const discount = order ? formatUtilityDiscount(order) : ''
  const baseAmount = order ? order.amount.replace(/\.00$/, '') : ''
  const normalizedPaymentAmount = normalizeVndAmount(paymentAmount)

  return (
    <Screen
      header={<ScreenHeader title="Kết quả tiện ích" onBack={navigation.onBack} centered={Boolean(navigation.onBack)} />}
      contentContainerStyle={styles.liveContent}
      testID="utility-result-live"
      footer={
        <View style={styles.liveFooter}>
          <Button label="Kiểm tra lại trạng thái" variant="secondary" loading={refreshing} loadingLabel="Đang kiểm tra…" disabled={!orderId || refreshing} onPress={() => void refresh()} />
          {presentation.action === 'retry' && order && onRetry ? <Button label="Thử lại" onPress={() => onRetry(order)} /> : null}
          {presentation.action === 'home' && home ? <Button label="Về trang chủ" onPress={home} /> : null}
        </View>
      }
    >
      {!order ? (
        <View style={styles.card} accessibilityState={{ busy: !pollError }}>
          {pollError ? <Text accessibilityRole="alert" style={styles.error}>{pollError}</Text> : <><ActivityIndicator color={colors.primary} /><Text style={styles.hint}>Đang tải trạng thái đơn hàng…</Text></>}
        </View>
      ) : (
        <View style={styles.card}>
          <View style={[styles.resultBadge, styles[`tone_${presentation.tone}`]]}>
            {presentation.tone === 'success' ? <Smartphone size={22} color={colors.success} /> : <Clock3 size={22} color={presentation.tone === 'error' ? colors.error : colors.warning} />}
            <Text style={[styles.resultTitle, styles[`toneText_${presentation.tone}`]]}>{presentation.title}</Text>
          </View>
          <Text style={styles.body}>{presentation.description}</Text>
          {order.status === 'FAILED' ? <Text style={styles.hint}>{utilityStatusFailure(order.failureReason)}</Text> : null}
          <View style={styles.summaryCard}>
            <SummaryRow label="Mã giao dịch" value={order.orderId} />
            <SummaryRow label="Loại dịch vụ" value={order.type === 'TELCO_TOPUP' ? 'Nạp điện thoại' : 'Thanh toán hóa đơn'} />
            <SummaryRow label="Giá trị đơn" value={formatVnd(baseAmount)} />
            {order.voucherCode ? <SummaryRow label="Mã ưu đãi" value={order.voucherCode} /> : null}
            <SummaryRow label="Chiết khấu từ máy chủ" value={discount} />
            <SummaryRow label="Số tiền Payment" value={paymentLoading ? 'Đang tải…' : normalizedPaymentAmount ? formatVnd(normalizedPaymentAmount) : 'Chưa có dữ liệu Payment'} strong />
            <SummaryRow label="Thời gian" value={resultTime} />
          </View>
          {pollError ? <Text accessibilityRole="alert" style={styles.error}>{pollError}</Text> : null}
          {paymentError ? <Text accessibilityRole="alert" style={styles.error}>{paymentError}</Text> : null}
        </View>
      )}
      <Text style={styles.disclaimer}>FinVault — Ví điện tử cá nhân &amp; thanh toán số.</Text>
    </Screen>
  )
}

function utilityStatusFailure(reason: string | null | undefined): string {
  return reason === 'PROVIDER_REJECTED'
    ? 'Nhà cung cấp từ chối yêu cầu.'
    : reason === 'CHECKOUT_NOT_CREATED'
      ? 'Chưa tạo được yêu cầu thanh toán.'
      : reason
        ? 'Lý do thất bại đã được ẩn để tránh hiển thị dữ liệu kỹ thuật.'
        : 'Không có thêm thông tin về nguyên nhân thất bại.'
}

const styles = StyleSheet.create({
  liveContent: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: spacing.lg },
  liveFooter: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.background, gap: spacing.sm },
  tabs: { flexDirection: 'row', padding: spacing.xs, backgroundColor: colors.surface, borderRadius: radii.control, borderWidth: 1, borderColor: colors.border },
  tab: { flex: 1, minHeight: sizes.minimumTouchTarget, flexDirection: 'row', gap: spacing.sm, justifyContent: 'center', alignItems: 'center', borderRadius: radii.small },
  activeTab: { backgroundColor: colors.primarySoft },
  activeTabText: { ...typography.label, color: colors.primary },
  tabText: { ...typography.label, color: colors.textMuted },
  card: { backgroundColor: colors.surface, borderRadius: radii.card, padding: spacing.lg, gap: spacing.md, borderWidth: 1, borderColor: colors.border },
  sectionTitle: { ...typography.sectionTitle, color: colors.text },
  fieldLabel: { ...typography.label, color: colors.text },
  input: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: sizes.inputMinHeight, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radii.control, backgroundColor: colors.surface },
  textInput: { ...typography.body, fontSize: 16, color: colors.text, flex: 1, minHeight: 48 },
  hint: { ...typography.caption, color: colors.textMuted },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  denomination: { flexBasis: '30%', flexGrow: 1, minHeight: 54, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radii.control, padding: spacing.sm, alignItems: 'center', justifyContent: 'center' },
  provider: { flexBasis: '30%', flexGrow: 1, minHeight: 60, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radii.control, padding: spacing.sm, alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  selected: { borderColor: colors.primary, backgroundColor: colors.primarySoft, borderWidth: 1.5 },
  activeDenominationText: { ...typography.label, color: colors.primary },
  denominationText: { ...typography.label, color: colors.text },
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.primarySoft, borderRadius: radii.control, padding: spacing.md },
  contractNotice: { backgroundColor: colors.warningBackground, borderRadius: radii.control, padding: spacing.md, gap: spacing.xs },
  noticeTitle: { ...typography.label, color: colors.warning },
  summaryCard: { borderRadius: radii.control, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.md },
  summaryTitle: { ...typography.sectionTitle, color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.md },
  summaryValue: { ...typography.label, color: colors.text, textAlign: 'right', flexShrink: 1 },
  summaryValueStrong: { ...typography.label, color: colors.primary, textAlign: 'right', flexShrink: 1 },
  warning: { ...typography.body, color: colors.warning, backgroundColor: colors.warningBackground, borderRadius: radii.small, padding: spacing.md },
  sampleGroup: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md, gap: spacing.sm },
  sampleActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  sampleButton: { minHeight: sizes.minimumTouchTarget, borderWidth: 1, borderColor: colors.border, borderRadius: radii.small, justifyContent: 'center', paddingHorizontal: spacing.sm },
  sampleText: { ...typography.caption, color: colors.textMuted },
  error: { ...typography.body, color: colors.error },
  body: { ...typography.body, color: colors.text },
  disclaimer: { ...typography.caption, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.sm },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  pinSheet: { backgroundColor: colors.surface, borderTopLeftRadius: radii.sheet, borderTopRightRadius: radii.sheet, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
  pinHandle: { width: 40, height: 4, borderRadius: radii.pill, backgroundColor: colors.border, alignSelf: 'center', marginBottom: spacing.xs },
  pinClose: { width: 40, height: 40, borderRadius: radii.pill, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, justifyContent: 'center', alignItems: 'center' },
  pinSummaryCard: { borderRadius: radii.card, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.sm },
  pinDivider: { height: 1, backgroundColor: colors.border },
  pinAmount: { ...typography.screenTitle, color: colors.primary },
  resultBadge: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: radii.control, padding: spacing.md },
  resultTitle: { ...typography.sectionTitle },
  tone_neutral: { backgroundColor: colors.primarySoft },
  tone_success: { backgroundColor: colors.successBackground },
  tone_warning: { backgroundColor: colors.warningBackground },
  tone_error: { backgroundColor: colors.errorBackground },
  toneText_neutral: { color: colors.primary },
  toneText_success: { color: colors.success },
  toneText_warning: { color: colors.warning },
  toneText_error: { color: colors.error },
  tiny: { ...typography.caption, fontSize: 9, lineHeight: 13, color: colors.textMuted },
  sectionLabel: { ...typography.caption, fontSize: 10, fontFamily: 'BeVietnamPro-SemiBold', color: colors.textMuted },
  tile: { flexBasis: '30%', flexGrow: 1, minHeight: 78, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radii.control, padding: 9, alignItems: 'center', justifyContent: 'center', gap: 5 },
  tileAmount: { ...typography.label, fontFamily: 'BeVietnamPro-Bold', color: colors.text },
  voucherRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: colors.primary, borderStyle: 'dashed', borderRadius: radii.control, backgroundColor: colors.primarySoft, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.sm },
  voucherText: { ...typography.caption, fontWeight: '600', color: colors.primary, flexShrink: 1 },
  voucherAction: { ...typography.label, color: colors.primary },
})
