import { useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Landmark,
  ShieldCheck,
  Wallet,
  XCircle
} from 'lucide-react-native'
import { AmountField } from '../../components/AmountField'
import { Button } from '../../components/Button'
import { Screen } from '../../components/Screen'
import { ScreenHeader } from '../../components/ScreenHeader'
import { colors, radii, sizes, spacing, typography } from '../../theme/tokens'
import { TOPUP_PRESETS, formatVndAmount, isTopupTerminal } from './topup.schema'
import { useTopupFlow } from './useTopupFlow'
import type {
  AppForegroundPort,
  ExternalBrowserPort,
  TopupApiPort,
  TopupProvider,
  TopupRecord,
  TopupStatus
} from './types'

export interface TopupScreenProps {
  api: TopupApiPort
  browser?: ExternalBrowserPort
  foregroundPort?: AppForegroundPort
  approvedVnpayUrl?: string
  availableBalance?: string
  onBack?: () => void
  onReturnToWallet?: () => void
  onOpenHistory?: () => void
  onApproved?: (record: TopupRecord) => void
}

const TOPUP_STATUS_META: Record<
  TopupStatus,
  {
    title: string
    subtitle: string
    note: string
    badgeLabel: string
    tone: 'success' | 'warning' | 'error'
  }
> = {
  APPROVED: {
    title: 'Nạp tiền thành công',
    subtitle: 'Tiền đã được cộng vào số dư khả dụng Ví FinVault',
    note: 'Biên nhận đã được lưu an toàn vào Lịch sử giao dịch.',
    badgeLabel: 'Hoàn tất',
    tone: 'success'
  },
  PENDING: {
    title: 'Giao dịch đang chờ xác nhận',
    subtitle:
      'Hệ thống đang chờ phản hồi xác nhận từ cổng thanh toán. Kết quả sẽ được cập nhật ngay khi nhận được đối soát.',
    note: 'Bạn có thể bấm "Kiểm tra trạng thái" để tra soát trực tiếp mà không cần tạo lệnh nạp mới.',
    badgeLabel: 'Đang đối soát xử lý',
    tone: 'warning'
  },
  PROCESSING: {
    title: 'Giao dịch đang chờ xác nhận',
    subtitle:
      'Hệ thống đang đối soát dữ liệu với VNPAY IPN. Tuyệt đối không tự động kết luận nạp thành công cho đến khi nhận xác nhận cuối cùng.',
    note: 'Bạn có thể bấm "Kiểm tra trạng thái" để tra soát trực tiếp mà không cần tạo lệnh nạp mới.',
    badgeLabel: 'Đang xử lý',
    tone: 'warning'
  },
  FAILED: {
    title: 'Nạp tiền không thành công',
    subtitle:
      'Giao dịch nạp tiền qua cổng thanh toán không thành công hoặc đã bị từ chối từ phía ngân hàng/cổng thanh toán.',
    note: 'Nếu tài khoản ngân hàng của bạn đã bị trừ tiền, vui lòng lưu lại Mã giao dịch bên trên và liên hệ hỗ trợ để được đối soát.',
    badgeLabel: 'Thất bại',
    tone: 'error'
  },
  REJECTED: {
    title: 'Nạp tiền không thành công',
    subtitle: 'Yêu cầu nạp tiền đã bị từ chối bởi hệ thống hoặc cổng thanh toán.',
    note: 'Vui lòng kiểm tra lý do bên trên hoặc tạo yêu cầu nạp tiền mới.',
    badgeLabel: 'Bị từ chối',
    tone: 'error'
  },
  EXPIRED: {
    title: 'Yêu cầu nạp tiền đã hết hạn',
    subtitle: 'Phiên nạp tiền đã hết thời gian hiệu lực trước khi quá trình thanh toán hoàn tất.',
    note: 'Vui lòng tạo yêu cầu nạp tiền mới để tiếp tục. Nếu đã thanh toán trước đó, vui lòng kiểm tra trạng thái kèm mã giao dịch.',
    badgeLabel: 'Đã quá hạn',
    tone: 'warning'
  }
}

export function TopupScreen({
  api,
  browser,
  foregroundPort,
  approvedVnpayUrl,
  availableBalance,
  onBack,
  onReturnToWallet,
  onOpenHistory,
  onApproved
}: TopupScreenProps) {
  const [amountInput, setAmountInput] = useState('')
  const [provider, setProvider] = useState<TopupProvider>('vnpay')
  const flow = useTopupFlow({
    api,
    browser,
    foregroundPort,
    approvedVnpayUrl,
    onApproved
  })

  const locked = flow.phase === 'CREATING' || flow.phase === 'REDIRECTING' || flow.phase === 'POLLING'
  const showResultView = Boolean(
    flow.topupId ||
      flow.record ||
      flow.phase === 'REDIRECTING' ||
      flow.phase === 'POLLING' ||
      flow.phase === 'UNKNOWN'
  )

  if (showResultView) {
    const status: TopupStatus | 'UNKNOWN' = flow.record?.status ?? (flow.phase === 'UNKNOWN' ? 'UNKNOWN' : 'PENDING')
    const meta =
      status === 'UNKNOWN'
        ? {
            title: 'Chưa rõ kết quả giao dịch',
            subtitle:
              'Hệ thống chưa nhận được phản hồi cuối cùng từ máy chủ. Không tự cộng tiền khi chưa có xác nhận IPN.',
            note: 'Bạn có thể bấm "Kiểm tra trạng thái" để tra soát trực tiếp hoặc thử lại với cùng ý định giao dịch.',
            badgeLabel: 'Chưa rõ trạng thái',
            tone: 'warning' as const
          }
        : TOPUP_STATUS_META[status]

    const isTerminal = flow.record ? isTopupTerminal(flow.record.status) : false
    const isApproved = flow.record?.status === 'APPROVED'
    const amountLabel = flow.record
      ? `${isApproved ? '+' : ''}${formatVndAmount(flow.record.amount)}`
      : amountInput
        ? formatVndAmount(amountInput)
        : '—'

    const toneColors =
      meta.tone === 'success'
        ? { bg: colors.successBackground, fg: colors.success }
        : meta.tone === 'error'
          ? { bg: colors.errorBackground, fg: colors.error }
          : { bg: colors.warningBackground, fg: colors.warning }

    return (
      <Screen
        header={
          <ScreenHeader
            title="Kết quả nạp tiền"
            onBack={onBack ?? onReturnToWallet}
            badge={false}
          />
        }
        footer={
          <View style={styles.footer}>
            {!isTerminal && flow.topupId ? (
              <Button
                label="Kiểm tra trạng thái"
                loading={flow.phase === 'POLLING'}
                loadingLabel="Đang kiểm tra trạng thái..."
                onPress={() => void flow.refreshStatus()}
              />
            ) : null}

            {flow.phase === 'UNKNOWN' && !flow.topupId ? (
              <Button
                label="Thử lại yêu cầu nạp tiền"
                onPress={() => void flow.startTopup(amountInput, provider)}
              />
            ) : null}

            {isTerminal && !isApproved ? (
              <Button
                label={flow.record?.status === 'EXPIRED' ? 'Tạo yêu cầu nạp mới' : 'Thử lại'}
                onPress={() => {
                  flow.resetTopupFlow()
                }}
              />
            ) : null}

            {isApproved && onReturnToWallet ? (
              <Button label="Về trang chủ" onPress={onReturnToWallet} />
            ) : null}

            {isApproved && onOpenHistory ? (
              <Button label="Xem lịch sử giao dịch" variant="secondary" onPress={onOpenHistory} />
            ) : null}

            {isApproved ? (
              <Button
                label="Tạo giao dịch nạp mới"
                variant="secondary"
                onPress={() => {
                  setAmountInput('')
                  flow.resetTopupFlow()
                }}
              />
            ) : null}

            {!isApproved && onReturnToWallet ? (
              <Button label="Về trang chủ" variant="secondary" onPress={onReturnToWallet} />
            ) : null}

            <Text style={styles.disclaimer}>
              FinVault • Đồ án mô phỏng ví điện tử, không phải dịch vụ tài chính thật.
            </Text>
          </View>
        }
      >
        {/* Hero Result Card */}
        <View style={styles.heroCard}>
          <View style={[styles.statusCircle, { backgroundColor: toneColors.bg }]}>
            {meta.tone === 'success' ? (
              <CheckCircle2 size={36} color={toneColors.fg} />
            ) : meta.tone === 'error' ? (
              <XCircle size={36} color={toneColors.fg} />
            ) : status === 'EXPIRED' ? (
              <AlertTriangle size={36} color={toneColors.fg} />
            ) : (
              <Clock size={36} color={toneColors.fg} />
            )}
          </View>

          <Text style={styles.heroTitle}>{meta.title}</Text>
          <Text
            style={[
              styles.heroAmount,
              { color: isApproved ? colors.success : colors.text }
            ]}
          >
            {amountLabel}
          </Text>
          <Text style={styles.heroSubtitle}>{meta.subtitle}</Text>

          {flow.phase === 'POLLING' || flow.phase === 'REDIRECTING' ? (
            <View style={styles.inlineLoading}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.inlineLoadingText}>
                {flow.phase === 'REDIRECTING'
                  ? 'Đang mở cổng VNPAY Sandbox...'
                  : 'Đang kiểm tra kết quả từ hệ thống...'}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Error banner if API refresh failed */}
        {flow.errorMessage ? (
          <View style={styles.errorBanner}>
            <AlertCircle size={18} color={colors.error} />
            <Text style={styles.errorBannerText}>{flow.errorMessage}</Text>
          </View>
        ) : null}

        {/* Receipt Detail Card */}
        <View style={styles.card}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>
              {isApproved ? 'Mã giao dịch' : 'Mã tra soát'}
            </Text>
            <Text style={styles.detailValueStrong}>
              {flow.record?.code ?? flow.topupId ?? '—'}
            </Text>
          </View>

          {flow.topupId && flow.record?.code && flow.record.code !== flow.topupId ? (
            <>
              <View style={styles.divider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Mã đơn (topupId)</Text>
                <Text style={styles.detailValue}>{flow.topupId}</Text>
              </View>
            </>
          ) : null}

          <View style={styles.divider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>
              {isApproved ? 'Nguồn nạp' : 'Cổng thanh toán'}
            </Text>
            <Text style={styles.detailValue}>Cổng VNPAY (Sandbox)</Text>
          </View>

          <View style={styles.divider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Trạng thái xử lý</Text>
            <View style={[styles.statusPill, { backgroundColor: toneColors.bg }]}>
              <Text style={[styles.statusPillText, { color: toneColors.fg }]}>
                {meta.badgeLabel}
              </Text>
            </View>
          </View>

          {flow.record?.rejectReason ? (
            <>
              <View style={styles.divider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Lý do ghi nhận</Text>
                <Text style={[styles.detailValue, { color: colors.error }]}>
                  {flow.record.rejectReason}
                </Text>
              </View>
            </>
          ) : null}
        </View>

        {/* Guidance Note */}
        <View style={styles.noteCard}>
          <Text style={styles.noteText}>{meta.note}</Text>
        </View>
      </Screen>
    )
  }

  return (
    <Screen
      header={
        <ScreenHeader
          title="Nạp tiền"
          onBack={onBack ?? onReturnToWallet}
          right={
            <View style={styles.sandboxBadge}>
              <Text style={styles.sandboxBadgeText}>Sandbox</Text>
            </View>
          }
          badge={false}
        />
      }
      footer={
        <View style={styles.footer}>
          <Button
            label={provider === 'payos' ? 'Tiếp tục với PayOS VietQR' : 'Tiếp tục với VNPAY Sandbox'}
            loading={flow.phase === 'CREATING'}
            loadingLabel="Đang tạo yêu cầu nạp tiền..."
            disabled={locked}
            onPress={() => void flow.startTopup(amountInput, provider)}
          />
          <Text style={styles.disclaimer}>FinVault • Đồ án mô phỏng ví điện tử</Text>
        </View>
      }
    >
      {/* Wallet Source Card */}
      <View style={styles.sourceCard}>
        <View style={styles.sourceIcon}>
          <Wallet size={22} color={colors.primary} />
        </View>
        <View style={styles.grow}>
          <Text style={styles.sourceCaption}>Số dư khả dụng</Text>
          <Text style={styles.sourceAmount}>{availableBalance ?? 'Ví FinVault'}</Text>
        </View>
        <View style={styles.pillBadge}>
          <Text style={styles.pillBadgeText}>Ví cá nhân</Text>
        </View>
      </View>

      {/* Amount Input & Presets Card */}
      <View style={styles.card}>
        <AmountField
          centered
          label="Số tiền cần nạp (VND)"
          hint="10.000 - 100.000.000 ₫"
          value={amountInput}
          onChange={setAmountInput}
        />

        {flow.errorMessage ? (
          <View style={styles.errorBanner}>
            <AlertCircle size={18} color={colors.error} />
            <Text style={styles.errorBannerText}>{flow.errorMessage}</Text>
          </View>
        ) : null}

        <View style={styles.sectionGap}>
          <Text style={styles.captionLabel}>Gợi ý nhanh số tiền</Text>
          <View style={styles.presets}>
            {TOPUP_PRESETS.map((preset) => {
              const active = amountInput === preset
              return (
                <Pressable
                  key={preset}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active, disabled: locked }}
                  disabled={locked}
                  onPress={() => setAmountInput(preset)}
                  style={({ pressed }) => [
                    styles.presetChip,
                    active && styles.presetActive,
                    pressed && !locked && styles.pressed,
                    locked && styles.disabled
                  ]}
                >
                  <Text style={[styles.presetText, active && styles.presetTextActive]}>
                    {formatVndAmount(preset)}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        </View>

        <Text style={styles.helperText}>
          Khoảng số tiền nạp cho phép: 10.000 - 100.000.000 ₫. Kết quả chỉ xác nhận khi máy chủ
          nhận được thông báo IPN hợp lệ.
        </Text>
      </View>

      {/* Payment Method Card (VNPAY Sandbox / PayOS VietQR) */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Phương thức nạp tiền</Text>
          <View style={styles.pillBadge}>
            <Text style={styles.pillBadgeText}>
              {provider === 'payos' ? 'PayOS VietQR' : 'VNPAY Sandbox'}
            </Text>
          </View>
        </View>

        <View style={styles.presets}>
          {([
            { key: 'vnpay', label: 'VNPAY Sandbox' },
            { key: 'payos', label: 'PayOS VietQR' }
          ] as const).map((item) => {
            const active = provider === item.key
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active, disabled: locked }}
                disabled={locked}
                onPress={() => setProvider(item.key)}
                style={({ pressed }) => [
                  styles.presetChip,
                  active && styles.presetActive,
                  pressed && !locked && styles.pressed,
                  locked && styles.disabled
                ]}
              >
                <Text style={[styles.presetText, active && styles.presetTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            )
          })}
        </View>

        <View style={styles.methodBox}>
          <View style={styles.methodIcon}>
            <Landmark size={22} color={colors.primary} />
          </View>
          <View style={styles.grow}>
            <Text style={styles.methodTitle}>
              {provider === 'payos' ? 'Chuyển khoản VietQR (PayOS)' : 'Cổng VNPAY'}
            </Text>
            <Text style={styles.methodSubtitle}>
              {provider === 'payos'
                ? 'Quét mã VietQR tự động cộng tiền ví'
                : 'Môi trường thử nghiệm sandbox'}
            </Text>
          </View>
          <ShieldCheck size={20} color={colors.primary} />
        </View>

        <View style={styles.divider} />

        <View style={styles.rowBetween}>
          <Text style={styles.detailLabel}>Phí nạp tiền</Text>
          <Text style={styles.freeText}>Miễn phí</Text>
        </View>

        <Text style={styles.helperText}>
          {provider === 'payos'
            ? 'Hệ thống tạo mã VietQR qua PayOS và tự động ghi có vào ví ngay khi nhận được webhook xác nhận.'
            : 'Giao dịch nạp tiền diễn ra trên môi trường Sandbox giả lập kết nối ngân hàng/thẻ nội địa để thử nghiệm tính năng nạp ví.'}
        </Text>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  sourceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.primarySoft,
    padding: spacing.md,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border
  },
  sourceIcon: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center'
  },
  sourceCaption: {
    ...typography.caption,
    color: colors.textMuted
  },
  sourceAmount: {
    ...typography.sectionTitle,
    color: colors.primary
  },
  grow: {
    flex: 1,
    minWidth: 0,
    gap: 2
  },
  pillBadge: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.primary
  },
  pillBadgeText: {
    ...typography.caption,
    color: colors.primary,
    fontFamily: 'BeVietnamPro-SemiBold'
  },
  sandboxBadge: {
    backgroundColor: colors.warningBackground,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill
  },
  sandboxBadgeText: {
    ...typography.caption,
    color: colors.warning,
    fontFamily: 'BeVietnamPro-SemiBold'
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md
  },
  sectionGap: {
    gap: spacing.sm
  },
  sectionTitle: {
    ...typography.sectionTitle,
    color: colors.text
  },
  captionLabel: {
    ...typography.caption,
    color: colors.textMuted
  },
  presets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm
  },
  presetChip: {
    minHeight: 40,
    justifyContent: 'center',
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: radii.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs
  },
  presetActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary
  },
  presetText: {
    ...typography.label,
    color: colors.text
  },
  presetTextActive: {
    color: colors.primary,
    fontFamily: 'BeVietnamPro-SemiBold'
  },
  methodBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.background,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md
  },
  methodIcon: {
    width: 42,
    height: 42,
    borderRadius: radii.control,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center'
  },
  methodTitle: {
    ...typography.button,
    color: colors.text
  },
  methodSubtitle: {
    ...typography.caption,
    color: colors.textMuted
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm
  },
  freeText: {
    ...typography.button,
    color: colors.success
  },
  helperText: {
    ...typography.caption,
    color: colors.textMuted
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.errorBackground,
    borderRadius: radii.control,
    padding: spacing.md
  },
  errorBannerText: {
    ...typography.label,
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
    gap: spacing.sm
  },
  statusCircle: {
    width: 68,
    height: 68,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs
  },
  heroTitle: {
    ...typography.screenTitle,
    color: colors.text,
    textAlign: 'center'
  },
  heroAmount: {
    ...typography.amount,
    textAlign: 'center'
  },
  heroSubtitle: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center'
  },
  inlineLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill
  },
  inlineLoadingText: {
    ...typography.caption,
    color: colors.primary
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
  statusPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill
  },
  statusPillText: {
    ...typography.caption,
    fontFamily: 'BeVietnamPro-SemiBold'
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border
  },
  noteCard: {
    backgroundColor: colors.primarySoft,
    borderRadius: radii.control,
    padding: spacing.md
  },
  noteText: {
    ...typography.caption,
    color: colors.text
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
  },
  pressed: {
    opacity: 0.75
  },
  disabled: {
    opacity: 0.5
  }
})
