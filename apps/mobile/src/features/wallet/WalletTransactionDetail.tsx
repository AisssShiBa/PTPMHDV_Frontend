import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Button } from '../../components/Button'
import { ScreenHeader } from '../../components/ScreenHeader'
import { Check, Clock3, CircleX, Copy, Wallet } from 'lucide-react-native'
import { Screen } from '../../components/Screen'
import type { ScaffoldStatus } from '../../lib/featureScaffold'
import { colors, radii, sizes, spacing, typography } from '../../theme/tokens'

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
export function WalletTransactionDetail({ status, data, preview = true, errorMessage, onRetry, onCopyId, onBack, onInspect, backLabel = 'Quay lại Lịch sử giao dịch' }: WalletTransactionDetailProps) {
  return (
    <Screen testID="wallet-transaction-detail" avoidKeyboard={false} header={<ScreenHeader title="Chi tiết giao dịch" badge={preview} onBack={onBack} onInspect={onInspect} />} footer={<View style={styles.footer}><Button label={backLabel} onPress={onBack} disabled={!onBack} /></View>}>
      {status === 'loading' ? <DetailSkeleton />
        : status === 'error' ? <DetailError errorMessage={errorMessage} onRetry={onRetry} />
          : status === 'empty' || !data ? (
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
  const Icon = data.statusTone === 'error' ? CircleX : data.statusTone === 'warning' ? Clock3 : Check
  return (
    <View style={styles.hero}>
      <View accessible={false} style={[styles.heroIcon, styles[data.statusTone]]}>
        <Icon size={34} color={data.statusTone === 'error' ? colors.error : colors.primary} strokeWidth={2.2} />
      </View>
      <Text style={styles.heroTitle}>{data.title}</Text>
      <Text style={[styles.amount, data.flow === 'in' && styles.incoming]}>{data.amountLabel}</Text>
      <Text style={[styles.statusBadge, styles[data.statusTone]]}>{data.statusLabel}</Text>
    </View>
  )
}

function TransactionInformation({ data, onCopyId }: { data: WalletTransactionDetailData; onCopyId?: (id: string) => void }) {
  return (
    <View style={styles.card}>
      <View style={styles.sectionHeading}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Thông tin giao dịch</Text>
        <Text style={styles.muted}>Thông tin ghi nhận</Text>
      </View>
      <View style={styles.idRow}>
        <View style={styles.idText}><DetailRow label="Mã giao dịch" value={data.transactionId} selectable /></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Sao chép mã giao dịch" accessibilityState={{ disabled: !onCopyId }} disabled={!onCopyId} onPress={() => onCopyId?.(data.transactionId)} style={styles.copyButton}>
          <Copy size={16} color={onCopyId ? colors.primary : colors.textMuted} />
        </Pressable>
      </View>
      <DetailRow label="Thời gian" value={data.timeLabel} />
      <DetailRow label="Loại giao dịch" value={data.typeLabel} />
      {data.counterparty ? <DetailRow label={data.counterparty.label} value={data.counterparty.name} detail={data.counterparty.detail} /> : null}
      {data.message ? <DetailRow label="Lời nhắn" value={data.message} /> : null}
      {data.refund ? <RefundInformation refund={data.refund} /> : null}
      <DetailRow label="Phí giao dịch" value={data.feeLabel ?? 'Không được cung cấp'} />
      <View style={styles.balanceSection}>
        <DetailRow label="Số dư sau giao dịch" value={data.balanceAfterLabel ?? 'Không được cung cấp'} />
        {data.balanceAfterLabel == null ? <Text style={styles.muted}>Bản ghi này không cung cấp số dư sau giao dịch.</Text> : null}
      </View>
    </View>
  )
}

function DetailRow({ label, value, detail, selectable = false }: { label: string; value: string; detail?: string; selectable?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <View style={styles.rowContent}>
        <Text selectable={selectable} numberOfLines={selectable ? 1 : undefined} ellipsizeMode="middle" style={styles.rowValue}>{value}</Text>
        {detail ? <Text style={styles.rowDetail}>{detail}</Text> : null}
      </View>
    </View>
  )
}

function RefundInformation({ refund }: { refund: NonNullable<WalletTransactionDetailData['refund']> }) {
  return (
    <View style={styles.refundSection}>
      <DetailRow label="Khoản thanh toán gốc" value={refund.originalAmountLabel} />
      <DetailRow label="Khoản hoàn tiền" value={refund.amountLabel} />
      {refund.referenceId ? <DetailRow label="Mã bút toán hoàn tiền" value={refund.referenceId} selectable /> : null}
    </View>
  )
}

function PaymentChannel({ label }: { label: string }) {
  return (
    <View style={styles.channelCard}>
      <View accessible={false} style={styles.channelIcon}><Wallet size={22} color={colors.primary} /></View>
      <View style={styles.channelText}>
        <Text style={styles.muted}>Kênh thanh toán</Text>
        <Text style={styles.rowValue}>{label}</Text>
      </View>
    </View>
  )
}

function DetailSkeleton() {
  return (
    <View accessible accessibilityLabel="Đang tải chi tiết giao dịch" accessibilityState={{ busy: true }} style={styles.stateCard}>
      <View style={styles.skeletonIcon} />
      <View style={styles.skeletonAmount} />
      {[0, 1, 2, 3].map((index) => <View key={index} style={styles.skeletonRow} />)}
    </View>
  )
}

function DetailError({ errorMessage, onRetry }: { errorMessage?: string; onRetry?: () => void }) {
  return (
    <View style={styles.stateCard}>
      <Text accessibilityRole="alert" style={styles.errorText}>Không thể tải chi tiết giao dịch.</Text>
      <Text style={styles.body}>{errorMessage || 'Kiểm tra kết nối và thử lại.'}</Text>
      <Button label="Thử lại" onPress={onRetry} disabled={!onRetry} />
    </View>
  )
}

const styles = StyleSheet.create({
  footer: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, backgroundColor: colors.background },
  heading: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  title: { ...typography.screenTitle, color: colors.text, flexShrink: 1 },
  previewBadge: { ...typography.caption, color: colors.warning, backgroundColor: colors.warningBackground, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radii.pill },
  muted: { ...typography.caption, color: colors.textMuted },
  body: { ...typography.body, color: colors.textMuted },
  hero: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  heroIcon: { width: 64, height: 64, borderRadius: radii.pill, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  heroSymbol: { ...typography.balance },
  heroTitle: { ...typography.label, color: colors.textMuted, textAlign: 'center' },
  amount: { ...typography.balance, color: colors.outgoing, textAlign: 'center', flexShrink: 1 },
  incoming: { color: colors.incoming },
  statusBadge: { ...typography.label, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.pill, overflow: 'hidden', textAlign: 'center' },
  success: { color: colors.success, backgroundColor: colors.successBackground },
  warning: { color: colors.warning, backgroundColor: colors.warningBackground },
  error: { color: colors.error, backgroundColor: colors.errorBackground },
  neutral: { color: colors.primary, backgroundColor: colors.primarySoft },
  card: { padding: spacing.lg, backgroundColor: colors.surface, borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, gap: spacing.lg },
  sectionHeading: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.sm, paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  sectionTitle: { ...typography.label, color: colors.text, fontWeight: '600' },
  idRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  idText: { flex: 1, minWidth: 160 },
  copyButton: { minHeight: sizes.minimumTouchTarget, minWidth: sizes.minimumTouchTarget, justifyContent: 'center', alignItems: 'center' },
  link: { ...typography.label, color: colors.primary },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.md },
  rowLabel: { ...typography.label, color: colors.textMuted, flexBasis: '38%', flexGrow: 1 },
  rowContent: { flex: 1, minWidth: 130, gap: spacing.xs },
  rowValue: { ...typography.label, color: colors.text, textAlign: 'right', fontVariant: ['tabular-nums'] },
  rowDetail: { ...typography.caption, color: colors.textMuted, textAlign: 'right' },
  balanceSection: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: spacing.lg, gap: spacing.sm },
  refundSection: { gap: spacing.lg },
  channelCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radii.card, padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  channelIcon: { width: sizes.minimumTouchTarget, height: sizes.minimumTouchTarget, borderRadius: radii.control, backgroundColor: colors.primarySoft, justifyContent: 'center', alignItems: 'center' },
  channelText: { flex: 1, gap: spacing.xs },
  stateCard: { minHeight: 240, padding: spacing.xl, gap: spacing.lg, backgroundColor: colors.surface, borderRadius: radii.card },
  errorText: { ...typography.body, color: colors.error },
  skeletonIcon: { width: 72, height: 72, borderRadius: radii.pill, backgroundColor: colors.disabled, alignSelf: 'center' },
  skeletonAmount: { width: '70%', height: 44, backgroundColor: colors.disabled, borderRadius: radii.small, alignSelf: 'center' },
  skeletonRow: { width: '100%', height: 24, backgroundColor: colors.disabled, borderRadius: radii.small },
})
