import { useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { ApiError } from '@finvault/api-client'
import {
  AlertCircle,
  CircleCheck,
  Clock3,
  QrCode,
  ShieldCheck,
  Store,
  XCircle
} from 'lucide-react-native'
import { AmountField } from '../../components/AmountField'
import { Button } from '../../components/Button'
import { Screen } from '../../components/Screen'
import { ScreenHeader } from '../../components/ScreenHeader'
import { TextField } from '../../components/TextField'
import { TransactionPinScreen, type TransactionPinAuthorization } from '../auth'
import { colors, radii, sizes, spacing, typography } from '../../theme/tokens'
import {
  buildMerchantPaymentHandoff,
  createIdempotencyKey,
  formatVnd,
  parseVndAmountString
} from './merchantQrPayment'
import type {
  MerchantPaymentHandoff,
  MerchantQrVerifyResult,
  P2pCheckoutResponse,
  P2pQuoteResponse,
  PaymentRecordResponse,
  QrApiPort
} from './types'

interface MerchantQrPayScreenProps {
  api: Pick<QrApiPort, 'p2pQuote' | 'p2pCheckout' | 'merchantCheckout' | 'verifyPin' | 'confirmPayment' | 'getPaymentById'>
  verified: MerchantQrVerifyResult
  qrToken?: string
  onProceedToPayment?: (handoff: MerchantPaymentHandoff) => void
  onPaymentSettled?: () => void
  onReturnToWallet: () => void
  onCancel: () => void
}

type PayStep = 'AMOUNT' | 'PIN' | 'RESULT'

function resolvePaymentStatusMeta(status: string): {
  label: string
  tone: 'success' | 'warning' | 'error'
} {
  const upper = status.toUpperCase()
  if (upper === 'COMPLETED' || upper === 'SUCCEEDED' || upper === 'SUCCESS') {
    return { label: 'Thanh toán thành công', tone: 'success' }
  }
  if (upper === 'FAILED' || upper === 'REJECTED' || upper === 'CANCELLED' || upper === 'EXPIRED') {
    return { label: 'Thanh toán không thành công', tone: 'error' }
  }
  return { label: 'Giao dịch đang xử lý', tone: 'warning' }
}

export function MerchantQrPayScreen({
  api,
  verified,
  qrToken,
  onProceedToPayment,
  onPaymentSettled,
  onReturnToWallet,
  onCancel
}: MerchantQrPayScreenProps) {
  const [step, setStep] = useState<PayStep>('AMOUNT')
  const [amountInput, setAmountInput] = useState('')
  const [noteInput, setNoteInput] = useState('')
  const [pinModalOpen, setPinModalOpen] = useState(false)
  const [quote, setQuote] = useState<P2pQuoteResponse | null>(null)
  const [checkout, setCheckout] = useState<P2pCheckoutResponse | null>(null)
  const [result, setResult] = useState<PaymentRecordResponse | null>(null)
  const [confirmedStatus, setConfirmedStatus] = useState('')
  const [confirmedAmount, setConfirmedAmount] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const idempotencyKeyRef = useRef<string>(createIdempotencyKey())
  const mountedRef = useRef(true)
  const settledPaymentIdRef = useRef<string | null>(null)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const resetConfirmationDraft = () => {
    idempotencyKeyRef.current = createIdempotencyKey()
    setQuote(null)
    setCheckout(null)
    setResult(null)
    setPinModalOpen(false)
    setConfirmedStatus('')
    setConfirmedAmount('')
    setError('')
    setStep('AMOUNT')
  }

  const handleAmountChange = (nextAmount: string) => {
    setAmountInput(nextAmount)
    // Any change to amount requires a fresh confirmation & Idempotency-Key.
    idempotencyKeyRef.current = createIdempotencyKey()
    if (quote || checkout) {
      setQuote(null)
      setCheckout(null)
      setPinModalOpen(false)
    }
  }

  const handleContinue = async () => {
    if (busy) return
    setError('')
    const parsed = parseVndAmountString(amountInput)
    if (!parsed.ok) {
      setError(parsed.message)
      return
    }

    const handoff = buildMerchantPaymentHandoff(verified, parsed.amount, noteInput)
    if (onProceedToPayment) {
      onProceedToPayment(handoff)
      return
    }

    if (api.merchantCheckout && qrToken) {
      setBusy(true)
      try {
        const created = await api.merchantCheckout(
          {
            qrToken,
            amount: handoff.amount,
            ...(handoff.note ? { note: handoff.note } : {})
          },
          idempotencyKeyRef.current
        )
        if (!mountedRef.current) return
        setQuote({
          destinationUserId: handoff.destinationUserId,
          destinationOwnerType: 'MERCHANT',
          amount: handoff.amount,
          fee: 0,
          expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString()
        })
        setCheckout(created)
        setConfirmedAmount(handoff.amount)
        setStep('PIN')
        setPinModalOpen(true)
      } catch (err) {
        if (!mountedRef.current) return
        setError(err instanceof ApiError ? err.message : 'Không thể tạo giao dịch thanh toán.')
      } finally {
        if (mountedRef.current) setBusy(false)
      }
      return
    }

    if (!api.p2pQuote || !api.p2pCheckout) {
      setError('Luồng thanh toán chưa được kết nối (chờ route payment từ Đạt/Khoa).')
      return
    }

    setBusy(true)
    try {
      const quoted = await api.p2pQuote({
        destinationUserId: handoff.destinationUserId,
        destinationOwnerType: handoff.destinationOwnerType,
        amount: handoff.amount
      })
      const created = await api.p2pCheckout(
        {
          destinationUserId: handoff.destinationUserId,
          destinationOwnerType: handoff.destinationOwnerType,
          amount: handoff.amount,
          ...(handoff.note ? { note: handoff.note } : {})
        },
        idempotencyKeyRef.current
      )
      if (!mountedRef.current) return
      setQuote(quoted)
      setCheckout(created)
      setConfirmedAmount(handoff.amount)
      setStep('PIN')
      setPinModalOpen(true)
    } catch (err) {
      if (!mountedRef.current) return
      setError(err instanceof ApiError ? err.message : 'Không thể tạo giao dịch thanh toán.')
    } finally {
      if (mountedRef.current) setBusy(false)
    }
  }

  const notifyPaymentSettled = (paymentId: string, status: string) => {
    if (status !== 'SUCCESS' || settledPaymentIdRef.current === paymentId) return
    settledPaymentIdRef.current = paymentId
    onPaymentSettled?.()
  }

  const handleConfirmWithToken = async (proof: TransactionPinAuthorization) => {
    setPinModalOpen(false)
    if (busy || !checkout) return
    if (
      proof.paymentId !== checkout.id ||
      proof.amount !== confirmedAmount ||
      proof.expiresAt <= Date.now()
    ) {
      setError('Phiên xác thực PIN không khớp giao dịch hiện tại. Vui lòng thử lại.')
      return
    }
    if (!api.confirmPayment) {
      setError('Luồng xác thực PIN chưa được kết nối.')
      return
    }

    setError('')
    setBusy(true)
    try {
      const confirmed = await api.confirmPayment(checkout.id, proof.transactionToken)
      notifyPaymentSettled(checkout.id, confirmed.status)
      const record = api.getPaymentById
        ? await api.getPaymentById(checkout.id).catch(() => null)
        : null
      if (record) notifyPaymentSettled(record.id, record.status)
      if (!mountedRef.current) return
      setConfirmedStatus(record?.status ?? confirmed.status)
      setConfirmedAmount(record?.amount ?? confirmedAmount)
      setResult(record)
      setStep('RESULT')
    } catch (err) {
      if (!mountedRef.current) return
      setError(err instanceof ApiError ? err.message : 'Không thể xác nhận thanh toán.')
    } finally {
      if (mountedRef.current) setBusy(false)
    }
  }

  const handleRefreshResult = async () => {
    if (busy || !checkout || !api.getPaymentById) return
    setBusy(true)
    setError('')
    try {
      const record = await api.getPaymentById(checkout.id)
      notifyPaymentSettled(record.id, record.status)
      if (!mountedRef.current) return
      setConfirmedStatus(record.status)
      setConfirmedAmount(record.amount)
      setResult(record)
    } catch (err) {
      if (!mountedRef.current) return
      setError(err instanceof ApiError ? err.message : 'Không thể tải trạng thái giao dịch.')
    } finally {
      if (mountedRef.current) setBusy(false)
    }
  }

  const receiptAmount = result?.amount ?? confirmedAmount
  const headerTitle =
    step === 'RESULT' ? 'Kết quả thanh toán' : 'Xác nhận thanh toán'

  const footer =
    step === 'AMOUNT' ? (
      <View style={styles.footer}>
        <Button
          label="Xác nhận và nhập PIN"
          loading={busy}
          loadingLabel="Đang tạo giao dịch..."
          onPress={() => void handleContinue()}
        />
        <Button
          label="Quét mã khác"
          variant="secondary"
          disabled={busy}
          onPress={onCancel}
        />
        <Text style={styles.disclaimer}>FinVault • Đồ án mô phỏng ví điện tử</Text>
      </View>
    ) : step === 'PIN' ? (
      <View style={styles.footer}>
        <Button
          label="Nhập mã PIN thanh toán"
          loading={busy}
          loadingLabel="Đang xác thực..."
          onPress={() => {
            setError('')
            setPinModalOpen(true)
          }}
        />
        <Button
          label="Đổi số tiền"
          variant="secondary"
          disabled={busy}
          onPress={resetConfirmationDraft}
        />
        <Text style={styles.disclaimer}>FinVault • Đồ án mô phỏng ví điện tử</Text>
      </View>
    ) : (
      <View style={styles.footer}>
        <Button label="Quay lại ví" onPress={onReturnToWallet} />
        {api.getPaymentById ? (
          <Button
            label="Kiểm tra lại trạng thái"
            variant="secondary"
            loading={busy}
            loadingLabel="Đang kiểm tra..."
            onPress={() => void handleRefreshResult()}
          />
        ) : null}
        <Text style={styles.disclaimer}>FinVault • Đồ án mô phỏng ví điện tử</Text>
      </View>
    )

  return (
    <>
      <Screen
        header={
        <ScreenHeader
          title={headerTitle}
          onBack={step === 'PIN' ? resetConfirmationDraft : onCancel}
          badge={false}
        />
      }
      footer={footer}
    >
      {/* Stitch 23_qr_pay_confirm_v2: Verified Merchant Card */}
      <View style={styles.card}>
        <View style={styles.qrBanner}>
          <QrCode size={18} color={colors.primary} />
          <Text style={styles.qrBannerText}>Thanh toán quét mã QR tại bàn</Text>
        </View>

        <Text style={styles.caption}>Đơn vị thụ hưởng</Text>
        <View style={styles.merchantRow}>
          <View style={styles.merchantIcon}>
            <Store size={24} color={colors.primary} />
          </View>
          <View style={styles.grow}>
            <Text style={styles.merchantName}>{verified.businessName}</Text>
            <Text style={styles.caption}>
              Điểm bán: {verified.outletName} ({verified.outletCode})
            </Text>
          </View>
          <View style={styles.verifiedBadge}>
            <CircleCheck size={14} color={colors.primary} />
            <Text style={styles.verifiedBadgeText}>Đã xác thực</Text>
          </View>
        </View>

        <View style={styles.divider} />
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Mã Merchant</Text>
          <Text style={styles.detailValue} numberOfLines={1}>
            {verified.merchantId}
          </Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Mã Điểm bán</Text>
          <Text style={styles.detailValue} numberOfLines={1}>
            {verified.outletId}
          </Text>
        </View>
      </View>

      {step === 'AMOUNT' ? (
        <>
          <View style={styles.card}>
            <AmountField
              centered
              label="Số tiền thanh toán (VND)"
              hint="Phí giao dịch: 0 ₫ (Miễn phí)"
              value={amountInput}
              onChange={handleAmountChange}
            />
            <TextField
              label="Nội dung / Ghi chú (tùy chọn)"
              editable={!busy}
              maxLength={255}
              placeholder="Nội dung thanh toán"
              value={noteInput}
              onChangeText={setNoteInput}
            />
            {error ? (
              <View style={styles.errorBanner}>
                <AlertCircle size={18} color={colors.error} />
                <Text style={styles.errorBannerText}>{error}</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.securityCard}>
            <ShieldCheck size={20} color={colors.primary} />
            <Text style={styles.securityText}>
              Giao dịch yêu cầu xác thực bằng mã PIN 6 số ví FinVault. Vui lòng kiểm tra chính xác
              cửa hàng trước khi xác nhận.
            </Text>
          </View>
        </>
      ) : null}

      {step === 'PIN' && checkout ? (
        <>
          {/* Stitch 23_qr_pay_confirm_v2: Soft Amount Hero */}
          <View style={styles.amountHero}>
            <Text style={styles.caption}>Tổng tiền cần thanh toán</Text>
            <Text style={styles.heroAmount}>
              {formatVnd(quote?.amount ?? confirmedAmount)}
            </Text>
            <Text style={styles.caption}>
              Phí giao dịch: {formatVnd(String(quote?.fee ?? '0'))}
            </Text>
          </View>

          <View style={styles.card}>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Nguồn tiền trích nợ</Text>
              <Text style={styles.detailValueStrong}>Ví cá nhân FinVault</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Mã giao dịch</Text>
              <Text style={styles.detailValue} numberOfLines={1}>
                {checkout.id}
              </Text>
            </View>
            {noteInput.trim() ? (
              <>
                <View style={styles.divider} />
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Nội dung / Ghi chú</Text>
                  <Text style={styles.detailValue}>{noteInput.trim()}</Text>
                </View>
              </>
            ) : null}
          </View>

          {error ? (
            <View style={styles.errorBanner}>
              <AlertCircle size={18} color={colors.error} />
              <Text style={styles.errorBannerText}>{error}</Text>
            </View>
          ) : null}
        </>
      ) : null}

      {step === 'RESULT' ? (
        (() => {
          const statusMeta = resolvePaymentStatusMeta(confirmedStatus || 'PENDING')
          const toneColors =
            statusMeta.tone === 'success'
              ? { bg: colors.successBackground, fg: colors.success }
              : statusMeta.tone === 'error'
                ? { bg: colors.errorBackground, fg: colors.error }
                : { bg: colors.warningBackground, fg: colors.warning }

          return (
            <View style={styles.heroCard}>
              <View style={[styles.statusCircle, { backgroundColor: toneColors.bg }]}>
                {statusMeta.tone === 'success' ? (
                  <CircleCheck size={34} color={toneColors.fg} />
                ) : statusMeta.tone === 'error' ? (
                  <XCircle size={34} color={toneColors.fg} />
                ) : (
                  <Clock3 size={34} color={toneColors.fg} />
                )}
              </View>
              <Text style={styles.heroTitle}>{statusMeta.label}</Text>
              {receiptAmount ? (
                <Text style={[styles.heroAmount, { color: toneColors.fg }]}>
                  {formatVnd(receiptAmount)}
                </Text>
              ) : null}
              <Text style={styles.caption}>Trạng thái: {confirmedStatus || 'PENDING'}</Text>
              {checkout ? (
                <Text style={styles.caption}>Mã giao dịch: {checkout.id}</Text>
              ) : null}
              {error ? (
                <View style={styles.errorBanner}>
                  <AlertCircle size={18} color={colors.error} />
                  <Text style={styles.errorBannerText}>{error}</Text>
                </View>
              ) : null}
            </View>
          )
        })()
      ) : null}
      </Screen>
      {pinModalOpen && step === 'PIN' && checkout ? (
        <TransactionPinScreen
          request={{
            origin: 'payment',
            paymentId: checkout.id,
            amount: confirmedAmount,
            recipientLabel: `${verified.businessName} · ${verified.outletName}`,
          }}
          onCancel={() => setPinModalOpen(false)}
          onSuccess={(proof) => void handleConfirmWithToken(proof)}
        />
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md
  },
  qrBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.control
  },
  qrBannerText: {
    ...typography.button,
    color: colors.primary
  },
  merchantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md
  },
  merchantIcon: {
    width: 44,
    height: 44,
    borderRadius: radii.control,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center'
  },
  merchantName: {
    ...typography.sectionTitle,
    color: colors.text
  },
  grow: {
    flex: 1,
    minWidth: 0,
    gap: 2
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill
  },
  verifiedBadgeText: {
    ...typography.caption,
    color: colors.primary,
    fontFamily: 'BeVietnamPro-SemiBold'
  },
  amountHero: {
    backgroundColor: colors.primarySoft,
    borderRadius: radii.card,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.xs
  },
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm
  },
  statusCircle: {
    width: 64,
    height: 64,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center'
  },
  heroTitle: {
    ...typography.screenTitle,
    color: colors.text,
    textAlign: 'center'
  },
  heroAmount: {
    ...typography.amount,
    color: colors.primary,
    textAlign: 'center'
  },
  securityCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    backgroundColor: colors.primarySoft,
    borderRadius: radii.control,
    padding: spacing.md
  },
  securityText: {
    ...typography.caption,
    color: colors.text,
    flex: 1
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md
  },
  detailLabel: {
    ...typography.label,
    color: colors.textMuted,
    flexShrink: 0
  },
  detailValue: {
    ...typography.body,
    color: colors.text,
    textAlign: 'right',
    flex: 1
  },
  detailValueStrong: {
    ...typography.button,
    color: colors.text,
    textAlign: 'right',
    flex: 1
  },
  caption: {
    ...typography.caption,
    color: colors.textMuted
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.errorBackground,
    borderRadius: radii.control,
    padding: spacing.md,
    width: '100%'
  },
  errorBannerText: {
    ...typography.label,
    color: colors.error,
    flex: 1
  },
  footer: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: sizes.pagePadding,
    paddingVertical: spacing.md,
    gap: spacing.sm
  },
  disclaimer: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center'
  }
})
