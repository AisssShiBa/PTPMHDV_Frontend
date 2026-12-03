import type { FeatureScaffoldModel, ScaffoldNavigation } from '../../lib/featureScaffold'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  CircleAlert,
  CircleX,
  Clock3,
  Home,
  ReceiptText,
  ShieldCheck,
  UserRound,
  Wallet,
} from 'lucide-react-native'
import { AmountField } from '../../components/AmountField'
import { Button } from '../../components/Button'
import {
  PreviewCard,
  PreviewChoices,
  PreviewFields,
  PreviewLayout,
  PreviewRows,
} from '../../components/PreviewLayout'
import { PreviewResult } from '../../components/PreviewResult'
import { PreviewScenario } from '../../components/PreviewScenario'
import { Screen } from '../../components/Screen'
import { ScreenHeader } from '../../components/ScreenHeader'
import { TextField } from '../../components/TextField'
import { featureStyles as s } from '../../theme/featureStyles'
import { colors, radii, spacing, typography } from '../../theme/tokens'
import { usePaymentPreview, type PaymentPreviewModel } from './usePaymentPreview'
import type {
  P2pQuoteHandoff,
  PaymentPinHandlers,
  PaymentPinRequest,
  PaymentView,
} from './types'

export type PaymentScreenProps = {
  view: PaymentView
  origin?: 'merchant'
  onSubmitQuote?: (handoff: P2pQuoteHandoff) => void
  onRequestPin?: (request: PaymentPinRequest, handlers: PaymentPinHandlers) => void
} & ScaffoldNavigation

export function PaymentScreen({
  view,
  origin,
  onSubmitQuote,
  onRequestPin,
  ...navigation
}: PaymentScreenProps) {
  const model = usePaymentPreview(view, origin, { onSubmitQuote, onRequestPin })

  // Live authenticated P2P flow renders strictly by store stage without invoking mock auth/verify routes
  if (model.isLive) {
    return <LivePaymentFlowScreen model={model} navigation={navigation} />
  }

  // Preview mode (and merchant preview) preserves 100% fixture behavior
  const scaffoldModel = model as unknown as FeatureScaffoldModel
  return (
    <PreviewLayout
      model={scaffoldModel}
      navigation={navigation}
      showActions
      operation={view !== 'result'}
      title={
        view === 'result'
          ? 'FinVault'
          : view === 'transfer'
            ? 'Chuyển tiền'
            : 'Xác nhận giao dịch'
      }
      actionDisabled={
        view === 'transfer'
          ? Boolean(model.draft.formState && model.draft.formState !== 'ready') ||
            Boolean(model.draft.lookup && model.draft.lookup !== 'found')
          : model.draft.quoteState === 'expired'
      }
      actionLabel={
        view === 'transfer' ? 'Tiếp tục (Bước 2: Xác nhận)' : 'Xác nhận và nhập PIN'
      }
      scenarios={[
        { field: 'formState', label: 'Nhập tiền', options: model.ui.formStates },
        { field: 'lookup', label: 'Tra cứu', options: model.ui.lookup },
        { field: 'quoteState', label: 'Báo giá', options: model.ui.quotes },
        { field: 'resultVariant', label: 'Kết quả', options: model.ui.results },
      ]}
    >
      {view === 'transfer' ? (
        <PreviewTransferEntry model={model} />
      ) : view === 'result' ? (
        <PreviewResult model={scaffoldModel} variants={model.ui.results} />
      ) : (
        <PreviewTransferReview model={model} confirm={view === 'confirm'} />
      )}
    </PreviewLayout>
  )
}

function LivePaymentFlowScreen({
  model,
  navigation,
}: {
  model: PaymentPreviewModel
  navigation: ScaffoldNavigation
}) {
  const stage = model.liveStage
  const transferVm = model.liveTransfer
  const quoteVm = model.liveQuote
  const confirmVm = model.liveConfirm
  const receiptVm = model.liveReceipt

  const headerTitle =
    stage === 'transfer'
      ? 'Chuyển tiền'
      : stage === 'quote'
        ? 'Xác nhận giao dịch'
        : stage === 'confirm'
          ? 'Xác thực giao dịch'
          : 'Biên lai giao dịch'

  let footer: React.ReactNode
  if (stage === 'transfer' && transferVm) {
    footer = (
      <View style={localStyles.footerBar}>
        <Button
          label="Tiếp tục"
          loading={transferVm.quoting}
          loadingLabel="Đang lấy báo giá…"
          disabled={!transferVm.canRequestQuote}
          onPress={() => {
            void model.onRequestQuote?.(navigation.onNext)
          }}
        />
      </View>
    )
  } else if (stage === 'quote' && quoteVm) {
    const isUnknownRetry = quoteVm.checkoutPhase === 'unknown'
    footer = (
      <View style={localStyles.footerBar}>
        <Button
          label={
            isUnknownRetry
              ? 'Thử lại kiểm tra giữ tiền'
              : 'Xác nhận và nhập PIN'
          }
          loading={quoteVm.submittingCheckout}
          loadingLabel="Đang khởi tạo giữ tiền…"
          disabled={!quoteVm.canSubmitQuote}
          onPress={() => {
            void model.onConfirmQuote?.()
          }}
        />
      </View>
    )
  } else if (stage === 'confirm' && confirmVm) {
    if (confirmVm.phase === 'confirming' || confirmVm.phase === 'checking') {
      footer = (
        <View style={localStyles.footerBar}>
          <Button
            label="Đang xác nhận giao dịch…"
            loading
            loadingLabel="Đang xử lý xác nhận…"
            disabled
            onPress={() => {}}
          />
        </View>
      )
    } else if (confirmVm.phase === 'awaiting-d05') {
      footer = (
        <View style={localStyles.footerBar}>
          <Text style={localStyles.pendingIntegrationHint}>
            Đơn giữ tiền đã được tạo. Chờ ghép bàn phím PIN dùng chung (D05) để gửi xác thực.
          </Text>
          <Button
            label="Kiểm tra trạng thái giao dịch"
            variant="secondary"
            onPress={() => {
              void model.onCheckStatus?.()
            }}
          />
        </View>
      )
    } else if (confirmVm.phase === 'awaiting-pin' || confirmVm.phase === 'pin-required') {
      footer = (
        <View style={localStyles.footerBar}>
          <Button
            label={
              confirmVm.phase === 'pin-required'
                ? 'Nhập lại mã PIN mới'
                : 'Nhập mã PIN xác nhận'
            }
            disabled={!confirmVm.canOpenPin}
            onPress={() => model.onOpenPinPrompt?.()}
          />
        </View>
      )
    }
  } else if (stage === 'result' && receiptVm) {
    const exitActions =
      navigation.actions?.filter(
        (item) => item.label.includes('Về Ví') || item.label.includes('Lịch sử')
      ) ?? []
    const primaryExit = exitActions[0]
    const secondaryExit = exitActions[1]

    footer = (
      <View style={localStyles.footerBar}>
        {receiptVm.canCheckStatus || receiptVm.checkingStatus ? (
          <Button
            label="Kiểm tra lại trạng thái"
            loading={receiptVm.checkingStatus}
            loadingLabel="Đang kiểm tra trạng thái…"
            onPress={() => {
              void model.onCheckStatus?.()
            }}
          />
        ) : null}

        {receiptVm.canStartNewTransfer ? (
          <>
            {primaryExit ? (
              <Button
                label={primaryExit.label.replace(' (mẫu)', '')}
                leftIcon={<Home size={18} color={colors.primaryForeground} />}
                onPress={() => {
                  model.onStartNewTransfer?.()
                  primaryExit.onPress()
                }}
              />
            ) : null}
            <View style={localStyles.footerSecondaryRow}>
              {secondaryExit ? (
                <Button
                  label={secondaryExit.label.replace(' (mẫu)', '')}
                  variant="secondary"
                  style={localStyles.footerSecondaryBtn}
                  onPress={() => {
                    model.onStartNewTransfer?.()
                    secondaryExit.onPress()
                  }}
                />
              ) : null}
              <Button
                label="Giao dịch mới"
                variant={primaryExit ? 'secondary' : 'primary'}
                style={localStyles.footerSecondaryBtn}
                onPress={() => {
                  if (model.onStartNewTransfer?.() && navigation.onBack) {
                    navigation.onBack()
                  }
                }}
              />
            </View>
          </>
        ) : null}
      </View>
    )
  }

  return (
    <Screen
      avoidKeyboard
      contentContainerStyle={localStyles.content}
      testID={`payment-${stage}-live`}
      header={
        <ScreenHeader
          title={headerTitle}
          onBack={navigation.onBack}
          centered={Boolean(navigation.onBack)}
          badge={false}
        />
      }
      footer={footer}
    >
      {stage === 'transfer' && transferVm ? (
        <LiveTransferEntry model={model} vm={transferVm} />
      ) : null}
      {stage === 'quote' && quoteVm ? (
        <LiveQuoteReview model={model} vm={quoteVm} onBack={navigation.onBack} />
      ) : null}
      {stage === 'confirm' && confirmVm ? (
        <LiveConfirmStage model={model} vm={confirmVm} />
      ) : null}
      {stage === 'result' && receiptVm ? (
        <LiveReceiptStage vm={receiptVm} />
      ) : null}

      <Text style={localStyles.footerText}>
        FinVault · Đồ án mô phỏng ví điện tử, không phải dịch vụ tài chính thật.
      </Text>
    </Screen>
  )
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const mins = String(Math.floor(safe / 60)).padStart(2, '0')
  const secs = String(safe % 60).padStart(2, '0')
  return `${mins}:${secs}`
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => /[a-zA-ZÀ-ỹ0-9]/.test(part))
  if (parts.length === 0) return 'FV'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function TransferSteps({ activeStep }: { activeStep: 1 | 2 | 3 }) {
  const items: readonly { step: 1 | 2 | 3; label: string }[] = [
    { step: 1, label: 'Người nhận & số tiền' },
    { step: 2, label: 'Xác nhận' },
    { step: 3, label: 'Nhập PIN' },
  ]
  return (
    <View style={localStyles.stepper}>
      {items.map((item, idx) => {
        const isActive = item.step === activeStep
        const isDone = item.step < activeStep
        return (
          <View key={item.step} style={localStyles.stepItem}>
            <View
              style={[
                localStyles.stepCircle,
                isActive && localStyles.stepCircleActive,
                isDone && localStyles.stepCircleDone,
              ]}
            >
              {isDone ? (
                <Check size={12} color={colors.primary} strokeWidth={2.5} />
              ) : (
                <Text
                  style={[
                    localStyles.stepNumber,
                    isActive && localStyles.stepNumberActive,
                  ]}
                >
                  {item.step}
                </Text>
              )}
            </View>
            <Text
              numberOfLines={1}
              style={[
                localStyles.stepLabel,
                isActive && localStyles.stepLabelActive,
                isDone && localStyles.stepLabelDone,
              ]}
            >
              {item.label}
            </Text>
            {idx < items.length - 1 ? <View style={localStyles.stepLine} /> : null}
          </View>
        )
      })}
    </View>
  )
}

function LiveTransferEntry({
  model,
  vm,
}: {
  model: PaymentPreviewModel
  vm: NonNullable<PaymentPreviewModel['liveTransfer']>
}) {
  return (
    <>
      <TransferSteps activeStep={1} />

      {vm.lockedByPendingTransfer ? (
        <PreviewCard title="Giao dịch trước đang xử lý">
          <Text style={s.body}>
            Hiện đang có một yêu cầu chuyển tiền chưa xác định kết quả cuối cùng. Vui lòng hoàn tất kiểm tra trạng thái trước khi nhập giao dịch khác.
          </Text>
        </PreviewCard>
      ) : null}

      <View style={localStyles.balancePillRow}>
        <View style={localStyles.balancePill}>
          <Wallet size={15} color={colors.primary} />
          <Text style={localStyles.balancePillText}>
            {vm.availableBalanceLabel
              ? `Số dư khả dụng: ${vm.availableBalanceLabel}`
              : 'Ví cá nhân FinVault'}
          </Text>
        </View>
      </View>

      <PreviewCard>
        <Text style={localStyles.cardLabel}>Số điện thoại / Email / Tài khoản FinVault</Text>
        <TextField
          label=""
          placeholder="Nhập chính xác email hoặc số điện thoại"
          value={vm.recipientQuery}
          disabled={vm.lockedByPendingTransfer}
          onChangeText={(val) => model.onRecipientQueryChange?.(val)}
          onSubmitEditing={() => {
            if (vm.canLookup) void model.onLookupPress?.()
          }}
          error={vm.recipientQueryError || undefined}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />

        <Button
          label={
            vm.lookupCooldownSeconds > 0
              ? `Thử lại sau ${vm.lookupCooldownSeconds}s`
              : 'Kiểm tra người nhận'
          }
          variant="secondary"
          loading={vm.lookupStatus === 'searching'}
          loadingLabel="Đang kiểm tra…"
          disabled={!vm.canLookup}
          onPress={() => {
            void model.onLookupPress?.()
          }}
        />

        {vm.recipient ? (
          <View style={localStyles.recipientVerifiedCard}>
            <View style={localStyles.recipientAvatarSolid}>
              <Text style={localStyles.recipientAvatarText}>
                {getInitials(vm.recipient.maskedName)}
              </Text>
            </View>
            <View style={s.grow}>
              <Text style={localStyles.recipientName}>{vm.recipient.maskedName}</Text>
              <Text style={s.caption}>Ví FinVault cá nhân</Text>
            </View>
            <View style={localStyles.validBadge}>
              <Check size={12} color={colors.success} strokeWidth={2.5} />
              <Text style={localStyles.validBadgeText}>Hợp lệ</Text>
            </View>
          </View>
        ) : null}

        {vm.lookupError ? (
          <Text accessibilityRole="alert" style={localStyles.errorText}>
            {vm.lookupError}
          </Text>
        ) : null}
      </PreviewCard>

      <PreviewCard>
        <View style={localStyles.cardHeaderRow}>
          <Text style={localStyles.cardLabel}>Số tiền chuyển (VND)</Text>
          <View style={localStyles.infoPill}>
            <Text style={localStyles.infoPillText}>Báo giá trực tiếp</Text>
          </View>
        </View>

        <AmountField
          label=""
          centered
          hint="Chạm để chỉnh sửa số tiền"
          value={vm.amount}
          onChange={(val) => model.onAmountChange?.(val)}
        />

        {vm.amountError ? (
          <Text accessibilityRole="alert" style={localStyles.errorText}>
            {vm.amountError}
          </Text>
        ) : null}

        <PreviewChoices
          options={model.ui.amounts}
          value={vm.amount}
          onChange={(val) => model.onAmountChange?.(val)}
        />

        {vm.quoteError ? (
          <Text accessibilityRole="alert" style={localStyles.errorText}>
            {vm.quoteError}
          </Text>
        ) : null}
      </PreviewCard>

      <PreviewCard>
        <View style={localStyles.cardHeaderRow}>
          <Text style={localStyles.cardLabel}>Lời nhắn tới người nhận</Text>
          <Text style={s.caption}>{vm.note.length}/255</Text>
        </View>
        <TextField
          label=""
          placeholder="Nhập nội dung chuyển tiền (tùy chọn)"
          value={vm.note}
          disabled={vm.lockedByPendingTransfer}
          onChangeText={(val) => model.onNoteChange?.(val)}
          error={vm.noteError || undefined}
          maxLength={260}
        />
      </PreviewCard>
    </>
  )
}

function LiveQuoteReview({
  model,
  vm,
  onBack,
}: {
  model: PaymentPreviewModel
  vm: NonNullable<PaymentPreviewModel['liveQuote']>
  onBack?: () => void
}) {
  if (vm.state === 'quoting') {
    return (
      <PreviewCard>
        <View style={s.center}>
          <ActivityIndicator accessibilityLabel="Đang lấy báo giá" color={colors.primary} />
          <Text style={s.body}>Đang cập nhật báo giá mới…</Text>
        </View>
      </PreviewCard>
    )
  }

  if (vm.state === 'missing') {
    return (
      <PreviewCard title="Phiên báo giá không còn hiệu lực">
        <Text style={s.body}>
          Thông tin người nhận hoặc số tiền đã thay đổi hoặc không còn trong bộ nhớ tạm. Vui lòng quay lại bước nhập thông tin để lấy báo giá mới.
        </Text>
        {vm.quoteError ? (
          <Text accessibilityRole="alert" style={localStyles.errorText}>
            {vm.quoteError}
          </Text>
        ) : null}
        {vm.canRefreshQuote ? (
          <Button
            label="Lấy báo giá mới"
            variant="secondary"
            onPress={() => {
              void model.onRefreshQuote?.()
            }}
          />
        ) : null}
        {onBack ? (
          <Button label="Quay lại nhập thông tin" variant="secondary" onPress={onBack} />
        ) : null}
      </PreviewCard>
    )
  }

  const isExpired = vm.state === 'expired'
  const isCheckoutUnknown = vm.checkoutPhase === 'unknown'

  return (
    <>
      <TransferSteps activeStep={2} />

      {isCheckoutUnknown ? (
        <PreviewCard title="Chưa xác định được kết quả giữ tiền">
          <Text accessibilityRole="alert" style={localStyles.warningText}>
            {vm.checkoutError ||
              'Kết nối bị gián đoạn khi khởi tạo giữ tiền. Bấm Thử lại để kiểm tra cùng giao dịch mà không tạo khoản mới.'}
          </Text>
        </PreviewCard>
      ) : (
        <View
          style={[
            localStyles.quoteBanner,
            isExpired ? localStyles.quoteBannerExpired : localStyles.quoteBannerValid,
          ]}
        >
          <View style={localStyles.quoteBannerTop}>
            <View
              style={[
                localStyles.quoteBannerIcon,
                isExpired ? localStyles.quoteBannerIconExpired : localStyles.quoteBannerIconValid,
              ]}
            >
              <Clock3
                size={18}
                color={isExpired ? colors.error : colors.primaryForeground}
              />
            </View>
            <View style={s.grow}>
              <Text style={localStyles.quoteBannerTitle}>
                {isExpired ? 'Báo giá giao dịch đã hết hạn' : 'Báo giá giao dịch có hiệu lực'}
              </Text>
            </View>
            {!isExpired ? (
              <View style={localStyles.countdownPill}>
                <Clock3 size={12} color={colors.primary} />
                <Text style={localStyles.countdownText}>
                  {formatCountdown(vm.remainingSeconds)}
                </Text>
              </View>
            ) : null}
          </View>
          <Text style={s.caption}>
            {isExpired
              ? 'Thời hạn báo giá đã kết thúc. Vui lòng lấy lại báo giá trước khi xác nhận.'
              : 'Phí giao dịch và số tiền trừ ví được hệ thống backend cam kết trong thời hạn đếm ngược.'}
          </Text>
          {vm.quoteError ? (
            <Text accessibilityRole="alert" style={localStyles.errorText}>
              {vm.quoteError}
            </Text>
          ) : null}
          {vm.checkoutError ? (
            <Text accessibilityRole="alert" style={localStyles.errorText}>
              {vm.checkoutError}
            </Text>
          ) : null}
          {isExpired ? (
            <Button
              label={
                vm.quoteCooldownSeconds > 0
                  ? `Thử lại sau ${vm.quoteCooldownSeconds}s`
                  : 'Lấy lại báo giá'
              }
              disabled={!vm.canRefreshQuote}
              onPress={() => {
                void model.onRefreshQuote?.()
              }}
            />
          ) : null}
        </View>
      )}

      <PreviewCard>
        <View style={localStyles.cardHeaderRow}>
          <View style={localStyles.eyebrowRow}>
            <UserRound size={14} color={colors.primary} />
            <Text style={localStyles.eyebrow}>Thông tin người nhận</Text>
          </View>
          <View style={localStyles.infoPill}>
            <Text style={localStyles.infoPillText}>Ví FinVault cá nhân</Text>
          </View>
        </View>

        <View style={s.row}>
          <View style={localStyles.recipientAvatarSoft}>
            <Text style={localStyles.recipientAvatarSoftText}>
              {getInitials(vm.recipientMaskedName)}
            </Text>
          </View>
          <View style={s.grow}>
            <View style={localStyles.recipientNameRow}>
              <Text style={localStyles.recipientName}>{vm.recipientMaskedName}</Text>
              <View style={localStyles.validBadge}>
                <Text style={localStyles.validBadgeText}>Đã xác minh</Text>
              </View>
            </View>
            <Text style={s.caption}>Tài khoản nhận FinVault</Text>
          </View>
        </View>

        {vm.note ? (
          <View style={localStyles.noteInset}>
            <Text style={s.caption}>Lời nhắn người gửi:</Text>
            <Text style={localStyles.noteInsetText}>“{vm.note}”</Text>
          </View>
        ) : null}
      </PreviewCard>

      <PreviewCard>
        <View style={localStyles.cardHeaderRow}>
          <View style={localStyles.eyebrowRow}>
            <Wallet size={14} color={colors.primary} />
            <Text style={localStyles.eyebrow}>Hạch toán trừ ví</Text>
          </View>
          <Text style={s.caption}>Nguồn: Ví cá nhân FinVault</Text>
        </View>

        <View style={localStyles.amountHeroBox}>
          <Text style={s.caption}>Số tiền giao dịch:</Text>
          <Text style={localStyles.amountHeroValue}>{vm.amountLabel}</Text>
        </View>

        <PreviewRows rows={vm.rows} />
      </PreviewCard>

      <View style={s.source}>
        <ShieldCheck size={20} color={colors.primary} />
        <Text style={[s.caption, { flex: 1 }]}>
          Giao dịch yêu cầu xác thực bằng mã PIN 6 số. Kiểm tra kỹ thông tin người thụ hưởng trước khi tiếp tục.
        </Text>
      </View>
    </>
  )
}

function LiveConfirmStage({
  model,
  vm,
}: {
  model: PaymentPreviewModel
  vm: NonNullable<PaymentPreviewModel['liveConfirm']>
}) {
  if (vm.phase === 'contract-error') {
    return (
      <PreviewCard title="Cảnh báo không khớp dữ liệu giao dịch">
        <Text accessibilityRole="alert" style={localStyles.errorText}>
          {vm.errorMessage}
        </Text>
        {vm.paymentId ? (
          <Text selectable style={s.caption}>
            Mã đơn giữ tiền: {vm.paymentId}
          </Text>
        ) : null}
        <Button
          label="Kiểm tra trạng thái giao dịch"
          variant="secondary"
          onPress={() => {
            void model.onCheckStatus?.()
          }}
        />
      </PreviewCard>
    )
  }

  if (vm.phase === 'missing') {
    return (
      <PreviewCard title="Chưa có giao dịch chờ xác thực">
        <Text style={s.body}>
          Phiên giữ tiền không còn tồn tại trong bộ nhớ tạm. Vui lòng quay lại bước báo giá.
        </Text>
      </PreviewCard>
    )
  }

  return (
    <>
      <TransferSteps activeStep={3} />

      <View style={[localStyles.quoteBanner, localStyles.quoteBannerValid]}>
        <View style={localStyles.quoteBannerTop}>
          <View style={[localStyles.quoteBannerIcon, localStyles.quoteBannerIconValid]}>
            {vm.phase === 'confirming' || vm.phase === 'checking' ? (
              <ActivityIndicator size="small" color={colors.primaryForeground} />
            ) : (
              <Clock3 size={18} color={colors.primaryForeground} />
            )}
          </View>
          <View style={s.grow}>
            <Text style={localStyles.quoteBannerTitle}>
              {vm.phase === 'confirming' || vm.phase === 'checking'
                ? 'Đang xác nhận giao dịch'
                : vm.phase === 'pin-required'
                  ? 'Yêu cầu xác thực mã PIN mới'
                  : 'Đã khởi tạo khoản giữ tiền'}
            </Text>
          </View>
          {vm.holdRemainingSeconds > 0 &&
          vm.phase !== 'confirming' &&
          vm.phase !== 'checking' ? (
            <View style={localStyles.countdownPill}>
              <Clock3 size={12} color={colors.primary} />
              <Text style={localStyles.countdownText}>
                {formatCountdown(vm.holdRemainingSeconds)}
              </Text>
            </View>
          ) : null}
        </View>
        <Text style={s.caption}>
          {vm.phase === 'confirming'
            ? 'Đang gửi mã xác thực giao dịch lên máy chủ…'
            : vm.phase === 'checking'
              ? 'Đang đối soát kết quả thực thi giao dịch…'
              : 'Nhập mã PIN 6 số để hoàn tất xác thực khoản chuyển tiền.'}
        </Text>
        {vm.errorMessage ? (
          <Text accessibilityRole="alert" style={localStyles.errorText}>
            {vm.errorMessage}
          </Text>
        ) : null}
      </View>

      <PreviewCard>
        <View style={localStyles.cardHeaderRow}>
          <View style={localStyles.eyebrowRow}>
            <UserRound size={14} color={colors.primary} />
            <Text style={localStyles.eyebrow}>Người thụ hưởng</Text>
          </View>
        </View>
        <View style={s.row}>
          <View style={localStyles.recipientAvatarSoft}>
            <Text style={localStyles.recipientAvatarSoftText}>
              {getInitials(vm.recipientMaskedName)}
            </Text>
          </View>
          <View style={s.grow}>
            <Text style={localStyles.recipientName}>{vm.recipientMaskedName}</Text>
            <Text style={s.caption}>Ví cá nhân FinVault</Text>
          </View>
        </View>
      </PreviewCard>

      <PreviewCard>
        <View style={localStyles.cardHeaderRow}>
          <View style={localStyles.eyebrowRow}>
            <Wallet size={14} color={colors.primary} />
            <Text style={localStyles.eyebrow}>Chi tiết khoản cần xác thực</Text>
          </View>
        </View>
        <View style={localStyles.amountHeroBox}>
          <Text style={s.caption}>Tổng tiền trừ ví:</Text>
          <Text style={localStyles.amountHeroValue}>{vm.totalDebitLabel}</Text>
        </View>
        <PreviewRows rows={vm.rows} />
      </PreviewCard>
    </>
  )
}

function LiveReceiptStage({
  vm,
}: {
  vm: NonNullable<PaymentPreviewModel['liveReceipt']>
}) {
  if (!vm.hasReceipt) {
    return (
      <PreviewCard title="Chưa có biên lai giao dịch">
        <Text style={s.body}>{vm.message}</Text>
      </PreviewCard>
    )
  }

  const StatusIcon =
    vm.tone === 'success'
      ? CheckCircle2
      : vm.tone === 'error'
        ? CircleX
        : vm.tone === 'warning'
          ? Clock3
          : CircleAlert

  const iconColor =
    vm.tone === 'success'
      ? colors.success
      : vm.tone === 'error'
        ? colors.error
        : vm.tone === 'warning'
          ? colors.warning
          : colors.primary

  const badgeBg =
    vm.tone === 'success'
      ? colors.successBackground
      : vm.tone === 'error'
        ? colors.errorBackground
        : vm.tone === 'warning'
          ? colors.warningBackground
          : colors.primarySoft

  return (
    <>
      <View style={localStyles.receiptHero}>
        <View style={[localStyles.receiptIconCircle, { backgroundColor: badgeBg }]}>
          <StatusIcon size={34} color={iconColor} strokeWidth={2.2} />
        </View>
        <Text style={localStyles.receiptTitle}>{vm.title}</Text>
        <Text style={localStyles.receiptAmount}>{vm.amountHeadline}</Text>
        <View style={[localStyles.statusPillRow, { backgroundColor: badgeBg }]}>
          <StatusIcon size={14} color={iconColor} />
          <Text style={[localStyles.statusPillText, { color: iconColor }]}>
            {vm.badgeLabel}
          </Text>
        </View>
      </View>

      <PreviewCard>
        <PreviewRows rows={vm.rows} />
      </PreviewCard>

      <View style={localStyles.receiptNoteCard}>
        <ReceiptText size={16} color={colors.primary} />
        <Text style={[s.caption, { flex: 1 }]}>{vm.message}</Text>
      </View>
    </>
  )
}

// --- Preview Mode Components (Preserved intact for unauthenticated & catalog preview) ---

function PreviewTransferEntry({ model }: { model: PaymentPreviewModel }) {
  const scaffoldModel = model as unknown as FeatureScaffoldModel
  const lookup = model.draft.lookup ?? 'found'
  return (
    <>
      <View style={s.steps}>
        <Text style={s.stepActive}>① Người nhận & Số tiền</Text>
        <Text style={s.caption}>② Xác nhận</Text>
        <Text style={s.caption}>③ Nhập PIN</Text>
      </View>
      <PreviewScenario model={scaffoldModel} variants={model.ui.formStates} field="formState" />
      <View style={s.source}>
        <Wallet size={20} color={colors.primary} />
        <View style={s.grow}>
          <Text style={s.caption}>Nguồn trích ví · Ví FinVault</Text>
          <Text style={s.strong}>{model.ui.source[1].value}</Text>
        </View>
        <Text style={s.badge}>Ví cá nhân</Text>
      </View>
      <PreviewCard title="Người nhận">
        <PreviewFields model={scaffoldModel} ids={['recipient']} initialValues={model.ui.initial} />
        {lookup === 'found' ? (
          <View style={s.source}>
            <View style={s.smallAvatar}>
              <UserRound size={18} color={colors.primary} />
            </View>
            <View style={s.grow}>
              <Text style={s.strong}>{model.ui.recipientName}</Text>
              <Text style={s.caption}>Ví cá nhân FinVault</Text>
            </View>
            <ShieldCheck size={20} color={colors.primary} />
          </View>
        ) : lookup === 'searching' ? (
          <ActivityIndicator accessibilityLabel="Đang tìm người nhận mẫu" color={colors.primary} />
        ) : (
          <Text accessibilityRole="alert" style={s.muted}>
            {lookup === 'limited'
              ? 'Tạm giới hạn tra cứu. Thử lại sau (mẫu).'
              : 'Không tìm thấy người nhận (mẫu).'}
          </Text>
        )}
      </PreviewCard>
      <PreviewCard>
        <View style={s.row}>
          <Text style={s.section}>Số tiền chuyển</Text>
          <Text style={s.caption}>Phí: {model.ui.feeLabel} · Đã báo giá</Text>
        </View>
        <AmountField
          label="Số tiền (VND)"
          value={model.draft.amount ?? model.ui.initial.amount}
          onChange={(value) => model.setField('amount', value)}
        />
        <PreviewChoices
          options={model.ui.amounts}
          value={model.draft.amount ?? model.ui.initial.amount}
          onChange={(value) => model.setField('amount', value)}
        />
        <PreviewFields model={scaffoldModel} ids={['note']} initialValues={model.ui.initial} />
      </PreviewCard>
    </>
  )
}

function PreviewTransferReview({
  model,
  confirm,
}: {
  model: PaymentPreviewModel
  confirm: boolean
}) {
  const quote = model.draft.quoteState ?? 'valid'
  return (
    <>
      <PreviewCard
        soft
        title={
          quote === 'expired'
            ? 'Báo giá giao dịch đã hết hạn'
            : quote === 'changed'
              ? 'Báo giá giao dịch đã thay đổi'
              : 'Báo giá giao dịch có hiệu lực'
        }
      >
        <View style={s.row}>
          <Clock3 size={18} color={colors.primary} />
          <Text style={s.body}>
            {quote === 'valid'
              ? 'Báo giá giao dịch có hiệu lực · Mẫu'
              : 'Vui lòng lấy lại báo giá trước khi xác nhận.'}
          </Text>
        </View>
        {quote !== 'valid' ? (
          <Button label="Khôi phục báo giá mẫu" onPress={() => model.setField('quoteState', 'valid')} />
        ) : null}
      </PreviewCard>
      <PreviewCard title="Thông tin người nhận">
        <View style={s.row}>
          <View style={s.avatar}>
            <UserRound size={24} color={colors.primary} />
          </View>
          <Text style={s.strong}>{model.ui.recipientName}</Text>
        </View>
      </PreviewCard>
      <PreviewCard title={confirm ? 'Thông tin cần xác thực' : 'Hạch toán trừ ví'}>
        <View style={s.center}>
          <ArrowRight size={20} color={colors.primary} />
          <Text style={s.amount}>{model.ui.quoteAmount}</Text>
        </View>
        <PreviewRows
          rows={model.page.rows?.filter((row) => !row.label.includes('Người nhận'))}
        />
      </PreviewCard>
      <View style={s.source}>
        <ShieldCheck size={22} color={colors.primary} />
        <Text style={[s.caption, { flex: 1 }]}>
          Giao dịch yêu cầu xác thực bằng mã PIN 6 số. Kiểm tra kỹ thông tin người thụ hưởng trước khi tiếp tục.
        </Text>
      </View>
    </>
  )
}

const localStyles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  footerBar: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
    gap: spacing.sm,
  },
  footerSecondaryRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  footerSecondaryBtn: {
    flex: 1,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: spacing.xs,
  },
  stepItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  stepCircle: {
    width: 22,
    height: 22,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  stepCircleDone: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primarySoft,
  },
  stepNumber: {
    ...typography.caption,
    fontFamily: 'BeVietnamPro-SemiBold',
    color: colors.textMuted,
  },
  stepNumberActive: {
    color: colors.primaryForeground,
  },
  stepLabel: {
    ...typography.caption,
    color: colors.textMuted,
    flexShrink: 1,
  },
  stepLabelActive: {
    fontFamily: 'BeVietnamPro-SemiBold',
    color: colors.text,
  },
  stepLabelDone: {
    color: colors.primary,
  },
  stepLine: {
    width: 12,
    height: 1,
    backgroundColor: colors.border,
  },
  balancePillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  balancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
  },
  balancePillText: {
    ...typography.caption,
    fontFamily: 'BeVietnamPro-SemiBold',
    color: colors.primary,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardLabel: {
    ...typography.label,
    fontFamily: 'BeVietnamPro-SemiBold',
    color: colors.text,
  },
  infoPill: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  infoPillText: {
    ...typography.caption,
    fontFamily: 'BeVietnamPro-SemiBold',
    color: colors.primary,
  },
  recipientVerifiedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.control,
    padding: spacing.md,
  },
  recipientAvatarSolid: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recipientAvatarText: {
    ...typography.label,
    fontFamily: 'BeVietnamPro-Bold',
    color: colors.primaryForeground,
  },
  recipientAvatarSoft: {
    width: 42,
    height: 42,
    borderRadius: radii.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recipientAvatarSoftText: {
    ...typography.label,
    fontFamily: 'BeVietnamPro-Bold',
    color: colors.primary,
  },
  recipientNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  recipientName: {
    ...typography.label,
    fontFamily: 'BeVietnamPro-SemiBold',
    color: colors.text,
  },
  validBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.successBackground,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  validBadgeText: {
    ...typography.caption,
    fontFamily: 'BeVietnamPro-SemiBold',
    color: colors.success,
  },
  quoteBanner: {
    borderRadius: radii.card,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  quoteBannerValid: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.border,
  },
  quoteBannerExpired: {
    backgroundColor: colors.errorBackground,
    borderColor: colors.error,
  },
  quoteBannerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  quoteBannerIcon: {
    width: 32,
    height: 32,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quoteBannerIconValid: {
    backgroundColor: colors.primary,
  },
  quoteBannerIconExpired: {
    backgroundColor: colors.surface,
  },
  quoteBannerTitle: {
    ...typography.label,
    fontFamily: 'BeVietnamPro-SemiBold',
    color: colors.text,
  },
  countdownPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surface,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  countdownText: {
    ...typography.caption,
    fontFamily: 'BeVietnamPro-Bold',
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  eyebrow: {
    ...typography.caption,
    fontFamily: 'BeVietnamPro-SemiBold',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  noteInset: {
    backgroundColor: colors.background,
    borderRadius: radii.control,
    padding: 12,
    gap: 4,
  },
  noteInsetText: {
    ...typography.label,
    color: colors.text,
    fontStyle: 'italic',
  },
  amountHeroBox: {
    backgroundColor: colors.background,
    borderRadius: radii.control,
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    gap: 4,
  },
  amountHeroValue: {
    ...typography.amount,
    color: colors.text,
  },
  pendingIntegrationHint: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
  errorText: {
    ...typography.caption,
    color: colors.error,
  },
  warningText: {
    ...typography.caption,
    color: colors.warning,
  },
  receiptHero: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  receiptIconCircle: {
    width: 68,
    height: 68,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  receiptTitle: {
    ...typography.screenTitle,
    color: colors.text,
    textAlign: 'center',
  },
  receiptAmount: {
    ...typography.balance,
    fontSize: 34,
    lineHeight: 42,
    color: colors.text,
    textAlign: 'center',
  },
  statusPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  statusPillText: {
    ...typography.caption,
    fontFamily: 'BeVietnamPro-SemiBold',
  },
  receiptNoteCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.control,
    padding: 12,
  },
  footerText: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
})
