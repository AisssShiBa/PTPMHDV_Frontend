import { Pressable, StyleSheet, Text, View } from 'react-native'
import { ArrowLeft, Check, CheckCircle2, Clock3, CircleX, Copy, Wallet } from 'lucide-react-native'
import { Button } from '../../components/Button'
import { ScreenHeader } from '../../components/ScreenHeader'
import { Screen } from '../../components/Screen'
import type { ScaffoldStatus } from '../../lib/featureScaffold'
import { colors, radii, spacing, typography } from '../../theme/tokens'

export type WalletTransactionDetailData = {
  title: string
  amountLabel: string
  flow: 'in' | 'out' | 'none'
  statusLabel: string
  statusTone: 'success' | 'warning' | 'error' | 'neutral'
  transactionId: string
  timeLabel: string
  typeLabel: string
  counterparty?: { label: string; name: string; detail?: string }
  message?: string
  feeLabel?: string
  balanceAfterLabel?: string | null
  channelLabel?: string
  refund?: { originalAmountLabel: string; amountLabel: string; referenceId?: string }
}

export type WalletTransactionDetailProps = {
  status: ScaffoldStatus
  data?: WalletTransactionDetailData | null
  preview?: boolean
  errorMessage?: string
  onRetry?: () => void
  onCopyId?: (transactionId: string) => void
  onBack?: () => void
  backLabel?: string
  onExit?: () => void
  onInspect?: () => void
}

// Presentation only: the owning hook supplies formatted values and verified status.
export function WalletTransactionDetail({
  status,
  data,
  preview = true,
  errorMessage,
  onRetry,
  onCopyId,
  onBack,
  onInspect,
  backLabel = 'Quay lại Lịch sử giao dịch',
}: WalletTransactionDetailProps) {
  return (
    <Screen
      testID="wallet-transaction-detail"
      avoidKeyboard={false}
      header={
        <ScreenHeader
          title="Chi tiết giao dịch"
          badge={preview}
          onBack={onBack}
          onInspect={onInspect}
        />
      }
      footer={
        <View style={styles.footer}>
          <Button
            label={backLabel}
            leftIcon={<ArrowLeft size={18} color={onBack ? colors.primaryForeground : colors.disabledText} />}
            onPress={onBack}
            disabled={!onBack}
          />
        </View>
      }
    >
      {status === 'loading' ? (
        <DetailSkeleton />
      ) : status === 'error' ? (
        <DetailError errorMessage={errorMessage} onRetry={onRetry} />
      ) : status === 'empty' || !data ? (
        <View style={styles.stateCard}>
          <Text style={styles.sectionTitle}>Không tìm thấy giao dịch</Text>
          <Text style={styles.body}>Vui lòng quay lại lịch sử và chọn giao dịch khác.</Text>
        </View>
      ) : (
        <>
          <TransactionHero data={data} />
          <TransactionInformation data={data} onCopyId={onCopyId} />
          {data.channelLabel ? <PaymentChannel label={data.channelLabel} /> : null}
        </>
      )}
    </Screen>
  )
}

function TransactionHero({ data }: { data: WalletTransactionDetailData }) {
  const toneColor =
    data.statusTone === 'error'
      ? colors.error
      : data.statusTone === 'warning'
        ? colors.warning
        : data.statusTone === 'success'
          ? colors.success
          : colors.primary
  const HeroIcon =
    data.statusTone === 'error' ? CircleX : data.statusTone === 'warning' ? Clock3 : Check
  const BadgeIcon =
    data.statusTone === 'error'
      ? CircleX
      : data.statusTone === 'warning'
        ? Clock3
        : CheckCircle2

  return (
    <View style={styles.hero}>
      <View accessible={false} style={[styles.heroIcon, styles[`${data.statusTone}Bg`]]}>
        <HeroIcon size={32} color={toneColor} strokeWidth={2.4} />
      </View>
      <Text style={styles.heroTitle}>{data.title}</Text>
      <Text style={[styles.amount, data.flow === 'in' && styles.incoming]}>{data.amountLabel}</Text>
      <View style={[styles.statusBadge, styles[`${data.statusTone}Bg`]]}>
        <BadgeIcon size={14} color={toneColor} />
        <Text style={[styles.statusText, { color: toneColor }]}>{data.statusLabel}</Text>
      </View>
    </View>
  )
}

function TransactionInformation({
  data,
  onCopyId,
}: {
  data: WalletTransactionDetailData
  onCopyId?: (id: string) => void
}) {
  const isFreeFee =
    typeof data.feeLabel === 'string' &&
    (data.feeLabel.includes('Miễn phí') || /^0[\s₫đ]*$/i.test(data.feeLabel.trim()))

  return (
    <View style={styles.card}>
      <View style={styles.sectionHeading}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          Thông tin giao dịch
        </Text>
        <Text style={styles.muted}>Dữ liệu ghi nhận hệ thống</Text>
      </View>

      <View style={styles.row}>
        <Text style={styles.rowLabel}>Mã giao dịch</Text>
        <View style={styles.idValueRow}>
          <Text
            selectable
            numberOfLines={1}
            ellipsizeMode="middle"
            style={[styles.rowValue, styles.idValueText]}
          >
            {data.transactionId}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sao chép mã giao dịch"
            accessibilityState={{ disabled: !onCopyId }}
            disabled={!onCopyId}
            hitSlop={12}
            onPress={() => onCopyId?.(data.transactionId)}
            style={styles.copyButton}
          >
            <Copy size={15} color={onCopyId ? colors.textMuted : colors.disabled} />
          </Pressable>
        </View>
      </View>

      <DetailRow label="Thời gian" value={data.timeLabel} />
      <DetailRow label="Loại giao dịch" value={data.typeLabel} />
      {data.counterparty ? (
        <DetailRow
          label={data.counterparty.label}
          value={data.counterparty.name}
          detail={data.counterparty.detail}
        />
      ) : null}
      {data.message ? <DetailRow label="Lời nhắn" value={data.message} /> : null}
      {data.refund ? <RefundInformation refund={data.refund} /> : null}
      <DetailRow
        label="Phí giao dịch"
        value={data.feeLabel ?? 'Không được cung cấp'}
        valueTone={data.feeLabel ? (isFreeFee ? 'primary' : 'default') : 'muted'}
      />

      <View style={styles.balanceSection}>
        <View style={styles.row}>
          <Text style={styles.balanceLabel}>Số dư sau giao dịch</Text>
          <View style={styles.rowContent}>
            <Text
              style={[
                styles.balanceValue,
                data.balanceAfterLabel == null && styles.mutedValue,
              ]}
            >
              {data.balanceAfterLabel ?? 'Không được cung cấp'}
            </Text>
          </View>
        </View>
        {data.balanceAfterLabel == null ? (
          <Text style={styles.muted}>Bản ghi này không cung cấp số dư sau giao dịch.</Text>
        ) : null}
      </View>
    </View>
  )
}

function DetailRow({
  label,
  value,
  detail,
  selectable = false,
  valueTone = 'default',
}: {
  label: string
  value: string
  detail?: string
  selectable?: boolean
  valueTone?: 'default' | 'primary' | 'muted'
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <View style={styles.rowContent}>
        <Text
          selectable={selectable}
          numberOfLines={selectable ? 1 : undefined}
          ellipsizeMode="middle"
          style={[
            styles.rowValue,
            valueTone === 'primary' && styles.primaryValue,
            valueTone === 'muted' && styles.mutedValue,
          ]}
        >
          {value}
        </Text>
        {detail ? <Text style={styles.rowDetail}>{detail}</Text> : null}
      </View>
    </View>
  )
}

function RefundInformation({
  refund,
}: {
  refund: NonNullable<WalletTransactionDetailData['refund']>
}) {
  return (
    <View style={styles.refundSection}>
      <DetailRow label="Khoản thanh toán gốc" value={refund.originalAmountLabel} />
      <DetailRow label="Khoản hoàn tiền" value={refund.amountLabel} />
      {refund.referenceId ? (
        <DetailRow label="Mã bút toán hoàn tiền" value={refund.referenceId} selectable />
      ) : null}
    </View>
  )
}

function PaymentChannel({ label }: { label: string }) {
  return (
    <View style={styles.channelCard}>
      <View accessible={false} style={styles.channelIcon}>
        <Wallet size={20} color={colors.primary} />
      </View>
      <View style={styles.channelText}>
        <Text style={styles.channelEyebrow}>Kênh thanh toán</Text>
        <Text style={styles.channelValue}>{label}</Text>
      </View>
    </View>
  )
}

function DetailSkeleton() {
  return (
    <View
      accessible
      accessibilityLabel="Đang tải chi tiết giao dịch"
      accessibilityState={{ busy: true }}
      style={styles.stateCard}
    >
      <View style={styles.skeletonIcon} />
      <View style={styles.skeletonAmount} />
      {[0, 1, 2, 3].map((index) => (
        <View key={index} style={styles.skeletonRow} />
      ))}
    </View>
  )
}

function DetailError({
  errorMessage,
  onRetry,
}: {
  errorMessage?: string
  onRetry?: () => void
}) {
  return (
    <View style={styles.stateCard}>
      <Text accessibilityRole="alert" style={styles.errorText}>
        Không thể tải chi tiết giao dịch.
      </Text>
      <Text style={styles.body}>{errorMessage || 'Kiểm tra kết nối và thử lại.'}</Text>
      <Button label="Thử lại" onPress={onRetry} disabled={!onRetry} />
    </View>
  )
}

const styles = StyleSheet.create({
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    backgroundColor: colors.background,
  },
  muted: { ...typography.caption, color: colors.textMuted },
  body: { ...typography.body, color: colors.textMuted },
  hero: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  heroIcon: {
    width: 64,
    height: 64,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  heroTitle: { ...typography.label, color: colors.textMuted, textAlign: 'center' },
  amount: {
    ...typography.balance,
    fontSize: 34,
    lineHeight: 42,
    color: colors.text,
    textAlign: 'center',
    flexShrink: 1,
  },
  incoming: { color: colors.incoming },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
    marginTop: spacing.xs,
  },
  statusText: { ...typography.caption, fontFamily: 'BeVietnamPro-SemiBold' },
  successBg: { backgroundColor: colors.successBackground },
  warningBg: { backgroundColor: colors.warningBackground },
  errorBg: { backgroundColor: colors.errorBackground },
  neutralBg: { backgroundColor: colors.primarySoft },
  card: {
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 14,
  },
  sectionHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  sectionTitle: {
    ...typography.label,
    fontFamily: 'BeVietnamPro-SemiBold',
    color: colors.text,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  rowLabel: { ...typography.label, color: colors.textMuted, flexBasis: '38%', flexGrow: 1 },
  rowContent: { flex: 1, minWidth: 130, gap: 2 },
  rowValue: {
    ...typography.label,
    fontFamily: 'BeVietnamPro-SemiBold',
    color: colors.text,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  primaryValue: { color: colors.primary },
  mutedValue: { fontFamily: 'BeVietnamPro', color: colors.textMuted },
  rowDetail: { ...typography.caption, color: colors.textMuted, textAlign: 'right' },
  idValueRow: {
    flex: 1,
    minWidth: 130,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  idValueText: { flexShrink: 1 },
  copyButton: {
    padding: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  balanceSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: 14,
    gap: spacing.xs,
  },
  balanceLabel: {
    ...typography.label,
    fontFamily: 'BeVietnamPro-SemiBold',
    color: colors.text,
    flexBasis: '44%',
    flexGrow: 1,
  },
  balanceValue: {
    ...typography.sectionTitle,
    fontFamily: 'BeVietnamPro-Bold',
    color: colors.primary,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  refundSection: { gap: 14 },
  channelCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.card,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  channelIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.control,
    backgroundColor: colors.primarySoft,
    justifyContent: 'center',
    alignItems: 'center',
  },
  channelText: { flex: 1, gap: 2 },
  channelEyebrow: {
    ...typography.caption,
    fontSize: 10,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  channelValue: {
    ...typography.label,
    fontFamily: 'BeVietnamPro-SemiBold',
    color: colors.text,
  },
  stateCard: {
    minHeight: 240,
    padding: spacing.xl,
    gap: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
  },
  errorText: { ...typography.body, color: colors.error },
  skeletonIcon: {
    width: 72,
    height: 72,
    borderRadius: radii.pill,
    backgroundColor: colors.disabled,
    alignSelf: 'center',
  },
  skeletonAmount: {
    width: '70%',
    height: 44,
    backgroundColor: colors.disabled,
    borderRadius: radii.small,
    alignSelf: 'center',
  },
  skeletonRow: {
    width: '100%',
    height: 24,
    backgroundColor: colors.disabled,
    borderRadius: radii.small,
  },
})
