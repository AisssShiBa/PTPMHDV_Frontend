import { useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { ApiError } from '@finvault/api-client'
import { AlertCircle, CircleCheck, Monitor, QrCode, ShieldCheck, XCircle } from 'lucide-react-native'
import { Button } from '../../components/Button'
import { Screen } from '../../components/Screen'
import { ScreenHeader } from '../../components/ScreenHeader'
import { TransactionPinScreen, type TransactionPinAuthorization } from '../auth'
import { colors, radii, spacing, typography } from '../../theme/tokens'
import { formatVnd } from './merchantQrPayment'
import type { PaymentApprovalRecord, QrApiPort } from './types'

interface PaymentApprovalQrScreenProps {
  api: Pick<QrApiPort, 'confirmPayment' | 'getPaymentById'>
  payment: PaymentApprovalRecord
  title?: string
  onPaymentSettled?: () => void
  onReturnToWallet: () => void
  onCancel: () => void
}

function defaultPaymentTitle(type: string): string {
  const upper = type.toUpperCase()
  if (upper.includes('TRANSFER')) return 'Chuyển tiền từ FinVault Web'
  if (upper.includes('TOPUP')) return 'Nạp tiền điện thoại từ Web'
  if (upper.includes('BILL') || upper.includes('UTILITY')) return 'Thanh toán hóa đơn từ Web'
  return 'Xác nhận thanh toán từ Web'
}

export function PaymentApprovalQrScreen({
  api,
  payment,
  title,
  onPaymentSettled,
  onReturnToWallet,
  onCancel
}: PaymentApprovalQrScreenProps) {
  const normalizedAmount = payment.amount.replace(/\.0+$/, '')
  const [pinOpen, setPinOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState<string | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const displayTitle = title?.trim() || defaultPaymentTitle(payment.type ?? '')

  const handlePinSuccess = async (proof: TransactionPinAuthorization) => {
    setPinOpen(false)
    if (busy) return
    if (proof.paymentId !== payment.id || proof.amount !== normalizedAmount || proof.expiresAt <= Date.now()) {
      setError('Phiên xác thực PIN không khớp giao dịch. Vui lòng thử lại.')
      return
    }
    if (!api.confirmPayment) {
      setError('Luồng xác nhận thanh toán chưa được kết nối.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const res = await api.confirmPayment(payment.id, proof.transactionToken)
      if (!mountedRef.current) return
      setStatus(res.status)
      if (res.status === 'SUCCESS') {
        onPaymentSettled?.()
      }
    } catch (err) {
      if (!mountedRef.current) return
      setError(err instanceof ApiError ? err.message : 'Không thể xác nhận thanh toán.')
    } finally {
      if (mountedRef.current) setBusy(false)
    }
  }

  const isDone = status !== null
  const isSuccess = status === 'SUCCESS'

  const footer = isDone ? (
    <View style={styles.footer}>
      <Button label="Quay lại ví" onPress={onReturnToWallet} />
      <Text style={styles.disclaimer}>FinVault • Đồ án mô phỏng ví điện tử</Text>
    </View>
  ) : (
    <View style={styles.footer}>
      <Button
        label="Nhập mã PIN thanh toán"
        loading={busy}
        loadingLabel="Đang xác nhận…"
        onPress={() => {
          setError('')
          setPinOpen(true)
        }}
      />
      <Button label="Hủy" variant="secondary" disabled={busy} onPress={onCancel} />
      <Text style={styles.disclaimer}>FinVault • Đồ án mô phỏng ví điện tử</Text>
    </View>
  )

  return (
    <>
      <Screen
        header={
          <ScreenHeader
            title={isDone ? 'Kết quả thanh toán' : 'Xác nhận thanh toán Web'}
            onBack={isDone ? onReturnToWallet : onCancel}
            badge={false}
          />
        }
        footer={footer}
      >
        {isDone ? (
          <View style={styles.heroCard}>
            <View
              style={[
                styles.statusCircle,
                { backgroundColor: isSuccess ? colors.successBackground : colors.warningBackground }
              ]}
            >
              {isSuccess ? (
                <CircleCheck size={34} color={colors.success} />
              ) : status === 'FAILED' ? (
                <XCircle size={34} color={colors.error} />
              ) : (
                <QrCode size={34} color={colors.warning} />
              )}
            </View>
            <Text style={styles.heroTitle}>
              {isSuccess ? 'Đã xác nhận thanh toán' : `Trạng thái: ${status}`}
            </Text>
            <Text style={[styles.heroAmount, { color: isSuccess ? colors.success : colors.primary }]}>
              {formatVnd(normalizedAmount)}
            </Text>
            <Text style={styles.caption}>
              {isSuccess
                ? 'Trình duyệt FinVault Web sẽ tự động cập nhật kết quả giao dịch.'
                : 'Vui lòng kiểm tra trạng thái đơn trên màn hình Web.'}
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.card}>
              <View style={styles.banner}>
                <Monitor size={18} color={colors.primary} />
                <Text style={styles.bannerText}>Yêu cầu xác nhận từ FinVault Web</Text>
              </View>
              <Text style={styles.title}>{displayTitle}</Text>
              <View style={styles.amountBox}>
                <Text style={styles.caption}>Số tiền thanh toán</Text>
                <Text style={styles.heroAmount}>{formatVnd(normalizedAmount)}</Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.caption}>Mã thanh toán</Text>
                <Text style={styles.value} numberOfLines={1}>{payment.id}</Text>
              </View>
              {payment.note ? (
                <View style={styles.row}>
                  <Text style={styles.caption}>Nội dung</Text>
                  <Text style={styles.value}>{payment.note}</Text>
                </View>
              ) : null}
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
                Chỉ nhập PIN nếu chính bạn vừa tạo giao dịch này trên trình duyệt Web FinVault.
              </Text>
            </View>
          </>
        )}
      </Screen>

      {pinOpen ? (
        <TransactionPinScreen
          request={{
            origin: 'payment',
            paymentId: payment.id,
            amount: normalizedAmount,
            recipientLabel: displayTitle
          }}
          onCancel={() => setPinOpen(false)}
          onSuccess={(proof) => void handlePinSuccess(proof)}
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
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.control
  },
  bannerText: {
    ...typography.button,
    color: colors.primary
  },
  title: {
    ...typography.sectionTitle,
    color: colors.text
  },
  amountBox: {
    backgroundColor: colors.background,
    borderRadius: radii.control,
    padding: spacing.md,
    alignItems: 'center',
    gap: spacing.xs
  },
  heroAmount: {
    ...typography.amount,
    color: colors.primary
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md
  },
  caption: {
    ...typography.caption,
    color: colors.textMuted
  },
  value: {
    ...typography.body,
    color: colors.text,
    flex: 1,
    textAlign: 'right'
  },
  securityCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.primarySoft,
    borderRadius: radii.card,
    padding: spacing.md
  },
  securityText: {
    ...typography.caption,
    color: colors.text,
    flex: 1
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.errorBackground,
    borderRadius: radii.control,
    padding: spacing.md
  },
  errorBannerText: {
    ...typography.caption,
    color: colors.error,
    flex: 1
  },
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.md
  },
  statusCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center'
  },
  heroTitle: {
    ...typography.sectionTitle,
    color: colors.text,
    textAlign: 'center'
  },
  footer: {
    gap: spacing.sm
  },
  disclaimer: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center'
  }
})

