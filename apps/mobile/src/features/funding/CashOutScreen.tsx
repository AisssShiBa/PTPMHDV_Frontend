import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Landmark,
  Wallet,
  XCircle
} from 'lucide-react-native'
import { AmountField } from '../../components/AmountField'
import { Button } from '../../components/Button'
import { Screen } from '../../components/Screen'
import { ScreenHeader } from '../../components/ScreenHeader'
import { TextField } from '../../components/TextField'
import { colors, radii, sizes, spacing, typography } from '../../theme/tokens'
import {
  formatCashOutFailureReason,
  isCashOutInProgress,
  isCashOutTerminal
} from './cashout.schema'
import { formatVndAmount } from './topup.schema'
import { useCashOutFlow } from './useCashOutFlow'
import type {
  AppForegroundPort,
  CashOutApiPort,
  CashOutPinRequest,
  CashOutRecord,
  CashOutStatus
} from './types'

export interface CashOutScreenProps {
  api: CashOutApiPort
  authUserId?: string
  foregroundPort?: AppForegroundPort
  availableBalance?: string
  dailyRemainingLimit?: string
  onBack?: () => void
  onRequestPin?: (request: CashOutPinRequest) => Promise<string | null>
  onSettled?: (order: CashOutRecord) => void
  onReturnToWallet?: () => void
}

const CASHOUT_PRESETS = ['100000', '200000', '500000', '1000000'] as const

const VIETNAM_BANKS = [
  { bin: '970436', shortName: 'Vietcombank' },
  { bin: '970422', shortName: 'MB Bank' },
  { bin: '970407', shortName: 'Techcombank' },
  { bin: '970418', shortName: 'BIDV' },
  { bin: '970415', shortName: 'VietinBank' },
  { bin: '970416', shortName: 'ACB' },
  { bin: '970432', shortName: 'VPBank' },
  { bin: '970423', shortName: 'TPBank' },
  { bin: '970405', shortName: 'Agribank' },
  { bin: '970403', shortName: 'Sacombank' },
  { bin: '970437', shortName: 'HDBank' },
  { bin: '970428', shortName: 'Nam A Bank' },
] as const

const CASHOUT_STATUS_META: Record<
  CashOutStatus,
  {
    title: string
    accountingLabel: string
    stepIndex: number
    tone: 'primary' | 'warning' | 'success' | 'error'
  }
> = {
  REQUESTED: {
    title: 'Đã tạo lệnh · Chờ xác nhận PIN',
    accountingLabel: 'Chờ xác nhận PIN',
    stepIndex: 0,
    tone: 'primary'
  },
  HOLDING: {
    title: 'Đang tạm giữ tiền trong ví',
    accountingLabel: 'Đang khóa tạm giữ',
    stepIndex: 1,
    tone: 'warning'
  },
  PAYOUT_PENDING: {
    title: 'Đang chờ ngân hàng mô phỏng đối soát',
    accountingLabel: 'Đang chờ chi trả',
    stepIndex: 2,
    tone: 'warning'
  },
  SUCCEEDED: {
    title: 'Rút tiền mô phỏng thành công',
    accountingLabel: 'Đã trừ ví thành công',
    stepIndex: 3,
    tone: 'success'
  },
  FAILED: {
    title: 'Rút tiền mô phỏng thất bại',
    accountingLabel: 'Đã giải tỏa tiền tạm giữ',
    stepIndex: 3,
    tone: 'error'
  }
}

const ACCOUNTING_STEPS = [
  {
    title: 'Tạo yêu cầu rút tiền',
    description: 'Khởi tạo mã phiên lệnh rút trên FinVault'
  },
  {
    title: 'Tạm giữ tiền trong ví',
    description: 'Trích vào "Tiền đang giữ", không trừ vội khỏi ví'
  },
  {
    title: 'Chờ kết quả chi trả',
    description: 'Phát lệnh giải ngân sang SimBank (Mô phỏng)'
  },
  {
    title: 'Kết quả quyết toán ví',
    description: 'Trừ tiền giữ khi thành công / giải tỏa khi thất bại'
  }
] as const

export function CashOutScreen({
  api,
  authUserId,
  foregroundPort,
  availableBalance,
  dailyRemainingLimit,
  onBack,
  onRequestPin,
  onSettled,
  onReturnToWallet
}: CashOutScreenProps) {
  const [amountInput, setAmountInput] = useState('')
  const [selectedBankBin, setSelectedBankBin] = useState<string>(VIETNAM_BANKS[0].bin)
  const [destinationInput, setDestinationInput] = useState('')
  const [pinInput, setPinInput] = useState('')

  const flow = useCashOutFlow({
    api,
    authUserId,
    foregroundPort,
    onRequestPin,
    onSettled
  })

  const formLocked =
    flow.phase === 'CREATING' ||
    flow.phase === 'CONFIRMING' ||
    flow.phase === 'UNKNOWN' ||
    flow.order !== null

  if (flow.order) {
    const order = flow.order
    const meta = CASHOUT_STATUS_META[order.status]
    const toneColors =
      meta.tone === 'success'
        ? { bg: colors.successBackground, fg: colors.success }
        : meta.tone === 'error'
          ? { bg: colors.errorBackground, fg: colors.error }
          : meta.tone === 'warning'
            ? { bg: colors.warningBackground, fg: colors.warning }
            : { bg: colors.primarySoft, fg: colors.primary }

    const terminal = isCashOutTerminal(order.status)
    const inProgress = isCashOutInProgress(order.status)

    return (
      <Screen
        header={
          <ScreenHeader
            title="Lệnh rút tiền mô phỏng"
            onBack={onBack ?? onReturnToWallet}
            badge
          />
        }
        footer={
          <View style={styles.footer}>
            {inProgress || flow.phase === 'UNKNOWN' ? (
              <Button
                label="Kiểm tra trạng thái lệnh rút"
                onPress={() => void flow.reconcile()}
              />
            ) : null}

            {terminal ? (
              <Button
                label="Tạo lệnh rút mới"
                onPress={() => {
                  setAmountInput('')
                  setDestinationInput('')
                  setPinInput('')
                  flow.resetCashOutFlow()
                }}
              />
            ) : null}

            {onReturnToWallet ? (
              <Button
                label="Về trang chủ ví FinVault"
                variant="secondary"
                onPress={onReturnToWallet}
              />
            ) : null}

            <Text style={styles.disclaimer}>
              FinVault • Đồ án mô phỏng ví điện tử, không phải dịch vụ tài chính thật
            </Text>
          </View>
        }
      >
        {/* Hero Amount & Status Card */}
        <View style={styles.heroCard}>
          <View style={[styles.statusCircle, { backgroundColor: toneColors.bg }]}>
            {order.status === 'SUCCEEDED' ? (
              <CheckCircle2 size={34} color={toneColors.fg} />
            ) : order.status === 'FAILED' ? (
              <XCircle size={34} color={toneColors.fg} />
            ) : (
              <Clock size={34} color={toneColors.fg} />
            )}
          </View>
          <View style={[styles.statusPill, { backgroundColor: toneColors.bg }]}>
            <Text style={[styles.statusPillText, { color: toneColors.fg }]}>{meta.title}</Text>
          </View>
          <Text style={styles.heroAmount}>{formatVndAmount(order.amount)}</Text>
          <Text style={styles.heroSubtitle}>Số tiền yêu cầu rút về ngân hàng mô phỏng</Text>
        </View>

        {flow.errorMessage ? (
          <View style={styles.errorBanner}>
            <AlertCircle size={18} color={colors.error} />
            <Text style={styles.errorBannerText}>{flow.errorMessage}</Text>
          </View>
        ) : null}

        {order.status === 'PAYOUT_PENDING' ? (
          <View style={styles.warningBanner}>
            <AlertTriangle size={18} color={colors.warning} />
            <Text style={styles.warningText}>
              Giao dịch đang chờ đối soát. Tiền đang được tạm giữ và không tự giải tỏa cho đến khi
              máy chủ nhận kết quả cuối.
            </Text>
          </View>
        ) : null}

        {order.status === 'FAILED' ? (
          <View style={styles.errorBanner}>
            <AlertCircle size={18} color={colors.error} />
            <Text style={styles.errorBannerText}>
              {formatCashOutFailureReason(order.failureReason)}
            </Text>
          </View>
        ) : null}

        {/* PIN Confirmation Block when REQUESTED */}
        {flow.canConfirm ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Xác thực mã PIN để giữ tiền</Text>
            <Text style={styles.helperText}>
              Lệnh rút tiền chỉ tạm giữ và trừ ví sau khi bạn xác thực mã PIN 6 số.
            </Text>
            {!onRequestPin ? (
              <TextField
                label="Mã PIN giao dịch (6 số)"
                password
                editable={flow.phase !== 'CONFIRMING'}
                keyboardType="numeric"
                maxLength={6}
                placeholder="Nhập mã PIN 6 số"
                value={pinInput}
                onChangeText={setPinInput}
              />
            ) : null}
            <Button
              label="Xác nhận bằng mã PIN"
              loading={flow.phase === 'CONFIRMING'}
              loadingLabel="Đang xác nhận lệnh rút tiền..."
              onPress={() => {
                const enteredPin = pinInput
                setPinInput('')
                void flow.confirmWithSharedPin(enteredPin)
              }}
            />
          </View>
        ) : null}

        {/* 4-Step Accounting Progress Card */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Tiến trình hạch toán ví</Text>
            <View style={styles.pillBadge}>
              <Text style={styles.pillBadgeText}>Bước {meta.stepIndex + 1}/4</Text>
            </View>
          </View>

          <View style={styles.stepsList}>
            {ACCOUNTING_STEPS.map((step, index) => {
              const isDone =
                index < meta.stepIndex ||
                (index === meta.stepIndex && order.status === 'SUCCEEDED')
              const isFailed = index === 3 && order.status === 'FAILED'
              const isCurrent = index === meta.stepIndex && !terminal

              const badgeBg = isFailed
                ? colors.errorBackground
                : isDone
                  ? colors.successBackground
                  : isCurrent
                    ? colors.primarySoft
                    : colors.background
              const badgeFg = isFailed
                ? colors.error
                : isDone
                  ? colors.success
                  : isCurrent
                    ? colors.primary
                    : colors.textMuted
              const stateText = isFailed
                ? 'Đã giải tỏa'
                : isDone
                  ? 'Hoàn tất'
                  : isCurrent
                    ? 'Đang xử lý'
                    : 'Chưa đến'

              return (
                <View key={step.title} style={styles.stepRow}>
                  <View style={[styles.stepNumber, { backgroundColor: badgeBg }]}>
                    <Text style={[styles.stepNumberText, { color: badgeFg }]}>{index + 1}</Text>
                  </View>
                  <View style={styles.grow}>
                    <View style={styles.rowBetween}>
                      <Text
                        style={[
                          styles.stepTitle,
                          index > meta.stepIndex && styles.stepMuted
                        ]}
                      >
                        {step.title}
                      </Text>
                      <Text style={[styles.stepState, { color: badgeFg }]}>{stateText}</Text>
                    </View>
                    <Text style={styles.helperText}>{step.description}</Text>
                  </View>
                </View>
              )
            })}
          </View>
        </View>

        {/* Cash-Out Detail Card */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Chi tiết lệnh rút mô phỏng</Text>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Mã lệnh rút (Cố định)</Text>
            <Text style={styles.detailValueStrong}>{order.id}</Text>
          </View>
          <View style={styles.divider} />

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Ngân hàng nhận</Text>
            <Text style={styles.detailValue}>
              {order.destination || 'Ngân hàng Thử nghiệm SimBank'}
            </Text>
          </View>
          <View style={styles.divider} />

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Trạng thái hạch toán</Text>
            <Text style={[styles.detailValueStrong, { color: toneColors.fg }]}>
              {meta.accountingLabel}
            </Text>
          </View>
          <View style={styles.divider} />

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Phí giao dịch</Text>
            <Text style={styles.freeText}>0 ₫ (Miễn phí thử nghiệm)</Text>
          </View>
        </View>
      </Screen>
    )
  }

  const formattedAmount = amountInput ? formatVndAmount(amountInput) : '0 ₫'

  return (
    <Screen
      header={
        <ScreenHeader title="Rút tiền" onBack={onBack ?? onReturnToWallet} badge />
      }
      footer={
        <View style={styles.footer}>
          <Button
            label={
              flow.phase === 'UNKNOWN' ? 'Thử lại tạo lệnh rút' : 'Xác nhận và nhập PIN'
            }
            loading={flow.phase === 'CREATING'}
            loadingLabel="Đang tạo lệnh rút tiền..."
            disabled={flow.phase === 'CREATING'}
            onPress={() => {
              const trimmedAccount = destinationInput.trim()
              const bank = VIETNAM_BANKS.find((b) => b.bin === selectedBankBin)
              const formattedDest = trimmedAccount
                ? `${selectedBankBin}|${trimmedAccount}`
                : bank?.shortName || ''
              void flow.create({ amount: amountInput, destination: formattedDest })
            }}
          />
          <Text style={styles.disclaimer}>
            FinVault • Đồ án mô phỏng ví điện tử, không phải dịch vụ tài chính thật
          </Text>
        </View>
      }
    >
      {/* Simulation Warning Banner */}
      <View style={styles.warningBanner}>
        <AlertTriangle size={18} color={colors.warning} />
        <Text style={styles.warningText}>
          Chức năng mô phỏng cho đồ án học tập FinVault. Không liên kết ngân hàng thật và không
          chuyển tiền thật.
        </Text>
      </View>

      {/* Wallet Available Balance Card */}
      <View style={styles.sourceCard}>
        <View style={styles.sourceIcon}>
          <Wallet size={22} color={colors.primary} />
        </View>
        <View style={styles.grow}>
          <Text style={styles.sourceCaption}>Số dư khả dụng ví</Text>
          <Text style={styles.sourceAmount}>{availableBalance ?? 'Ví FinVault'}</Text>
        </View>
        <View style={styles.pillBadge}>
          <Text style={styles.pillBadgeText}>Ví cá nhân</Text>
        </View>
      </View>

      {/* Receiving Bank Account Card */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Tài khoản nhận</Text>
          <View style={styles.simBadge}>
            <Text style={styles.simBadgeText}>Mô phỏng</Text>
          </View>
        </View>

        <View style={styles.bankBox}>
          <View style={styles.methodIcon}>
            <Landmark size={22} color={colors.primary} />
          </View>
          <View style={styles.grow}>
            <Text style={styles.methodTitle}>
              {VIETNAM_BANKS.find((b) => b.bin === selectedBankBin)?.shortName || 'Ngân hàng nhận'}
            </Text>
            <Text style={styles.methodSubtitle}>Chuyển nhanh Napas 24/7 (Mô phỏng)</Text>
          </View>
          <CheckCircle2 size={20} color={colors.primary} />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.xs }}
        >
          {VIETNAM_BANKS.map((bank) => {
            const active = selectedBankBin === bank.bin
            return (
              <Pressable
                key={bank.bin}
                disabled={formLocked}
                onPress={() => setSelectedBankBin(bank.bin)}
                style={[
                  styles.presetChip,
                  active && styles.presetActive,
                  formLocked && styles.disabled,
                ]}
              >
                <Text style={[styles.presetText, active && styles.presetTextActive]}>
                  {bank.shortName}
                </Text>
              </Pressable>
            )
          })}
        </ScrollView>

        <TextField
          label="Số tài khoản nhận"
          editable={!formLocked}
          keyboardType="number-pad"
          maxLength={32}
          placeholder="Nhập số tài khoản ngân hàng"
          value={destinationInput}
          onChangeText={(val) => setDestinationInput(val.replace(/\s+/g, ''))}
        />
      </View>

      {/* Amount & Presets Card */}
      <View style={styles.card}>
        <AmountField
          centered
          label="Số tiền rút (VND)"
          hint="Miễn phí rút tiền thử nghiệm"
          value={amountInput}
          onChange={setAmountInput}
        />

        {flow.errorMessage ? (
          <View style={styles.errorBanner}>
            <AlertCircle size={18} color={colors.error} />
            <Text style={styles.errorBannerText}>{flow.errorMessage}</Text>
          </View>
        ) : null}

        <View style={styles.presets}>
          {CASHOUT_PRESETS.map((preset) => {
            const active = amountInput === preset
            return (
              <Pressable
                key={preset}
                accessibilityRole="button"
                accessibilityState={{ selected: active, disabled: formLocked }}
                disabled={formLocked}
                onPress={() => setAmountInput(preset)}
                style={({ pressed }) => [
                  styles.presetChip,
                  active && styles.presetActive,
                  pressed && !formLocked && styles.pressed,
                  formLocked && styles.disabled
                ]}
              >
                <Text style={[styles.presetText, active && styles.presetTextActive]}>
                  {formatVndAmount(preset)}
                </Text>
              </Pressable>
            )
          })}
        </View>

        {dailyRemainingLimit ? (
          <View style={styles.rowBetween}>
            <Text style={styles.helperText}>Hạn mức rút hôm nay còn lại:</Text>
            <Text style={styles.detailValueStrong}>{dailyRemainingLimit}</Text>
          </View>
        ) : null}

        <Text style={styles.helperText}>
          * Số tiền rút tối thiểu là 10.000 VND, tuân thủ số dư khả dụng và hạn mức rút trong
          ngày.
        </Text>
      </View>

      {/* Transaction Summary Card */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Tóm tắt giao dịch</Text>
          <Text style={styles.helperText}>Báo giá xác nhận</Text>
        </View>

        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Số tiền rút</Text>
          <Text style={styles.detailValue}>{formattedAmount}</Text>
        </View>

        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Phí giao dịch</Text>
          <Text style={styles.freeText}>0 ₫</Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.detailRow}>
          <View>
            <Text style={styles.detailValueStrong}>Tổng trừ ví FinVault</Text>
            <Text style={styles.helperText}>[Số tiền rút] + [Phí: 0 ₫]</Text>
          </View>
          <Text style={styles.totalAmount}>{formattedAmount}</Text>
        </View>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.warningBackground,
    borderRadius: radii.control,
    padding: spacing.md
  },
  warningText: {
    ...typography.caption,
    color: colors.warning,
    flex: 1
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
    borderRadius: radii.pill
  },
  pillBadgeText: {
    ...typography.caption,
    color: colors.primary,
    fontFamily: 'BeVietnamPro-SemiBold'
  },
  simBadge: {
    backgroundColor: colors.warningBackground,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill
  },
  simBadgeText: {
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
  sectionTitle: {
    ...typography.sectionTitle,
    color: colors.text
  },
  bankBox: {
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
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm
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
    color: colors.text
  },
  freeText: {
    ...typography.button,
    color: colors.success
  },
  totalAmount: {
    ...typography.sectionTitle,
    color: colors.primary,
    fontFamily: 'BeVietnamPro-Bold'
  },
  helperText: {
    ...typography.caption,
    color: colors.textMuted
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border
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
  statusPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill
  },
  statusPillText: {
    ...typography.caption,
    fontFamily: 'BeVietnamPro-SemiBold'
  },
  heroAmount: {
    ...typography.amount,
    color: colors.text,
    textAlign: 'center'
  },
  heroSubtitle: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center'
  },
  stepsList: {
    gap: spacing.md
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md
  },
  stepNumber: {
    width: 32,
    height: 32,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center'
  },
  stepNumberText: {
    ...typography.button
  },
  stepTitle: {
    ...typography.button,
    color: colors.text,
    flexShrink: 1
  },
  stepMuted: {
    color: colors.textMuted
  },
  stepState: {
    ...typography.caption,
    fontFamily: 'BeVietnamPro-SemiBold'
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
