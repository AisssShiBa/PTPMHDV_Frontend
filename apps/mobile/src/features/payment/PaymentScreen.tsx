import type { FeatureScaffoldModel, ScaffoldNavigation } from '../../lib/featureScaffold'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import {
  Check,
  CircleAlert,
  CircleX,
  Clock3,
  Send,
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
import { usePaymentPreview, type PaymentPreviewModel, type UsePaymentPreviewOptions } from './usePaymentPreview'
import type {
  P2pQuoteHandoff,
  PaymentPinHandlers,
  PaymentPinRequest,
  PaymentView,
} from './types'

export type PaymentScreenProps = {
  view: PaymentView
  origin?: 'merchant'
  dataSource?: Pick<UsePaymentPreviewOptions, 'mode' | 'ownerId'>
  senderName?: string
  initialRecipient?: string
  onSubmitQuote?: (handoff: P2pQuoteHandoff) => void
  onRequestPin?: (request: PaymentPinRequest, handlers: PaymentPinHandlers) => void
} & ScaffoldNavigation

export function PaymentScreen({
  view,
  origin,
  dataSource = { mode: 'preview' },
  senderName,
  initialRecipient,
  onSubmitQuote,
  onRequestPin,
  ...navigation
}: PaymentScreenProps) {
  const model = usePaymentPreview(view, origin, { ...dataSource, senderName, initialRecipient, onSubmitQuote, onRequestPin })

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
        ? 'Xác nhận chuyển tiền'
        : stage === 'confirm'
          ? 'Xác thực giao dịch'
          : 'Biên lai giao dịch'

  let footer: React.ReactNode
  if (stage === 'transfer' && transferVm) {
    footer = (
      <View style={localStyles.footerBar}>
        <Button
          label="Lấy báo giá"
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
            {exitActions.map((act, idx) => (
              <Button
                key={act.label}
                label={act.label.replace(' (mẫu)', '')}
                variant={idx === 0 ? 'primary' : 'secondary'}
                onPress={() => {
                  model.onStartNewTransfer?.()
                  act.onPress()
                }}
              />
            ))}
            <Button
              label="Thực hiện giao dịch mới"
              variant={exitActions.length > 0 ? 'secondary' : 'primary'}
              onPress={() => {
                if (model.onStartNewTransfer?.() && navigation.onBack) {
                  navigation.onBack()
                }
              }}
            />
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

function LiveTransferEntry({
  model,
  vm,
}: {
  model: PaymentPreviewModel
  vm: NonNullable<PaymentPreviewModel['liveTransfer']>
}) {
  return (
    <>
      <View style={s.steps}>
        <Text style={s.stepActive}>① Người nhận & Số tiền</Text>
        <Text style={s.caption}>② Xác nhận báo giá</Text>
        <Text style={s.caption}>③ Nhập PIN</Text>
      </View>

      {vm.lockedByPendingTransfer ? (
        <PreviewCard title="Giao dịch trước đang xử lý">
          <Text style={s.body}>
            Hiện đang có một yêu cầu chuyển tiền chưa xác định kết quả cuối cùng. Vui lòng hoàn tất kiểm tra trạng thái trước khi nhập giao dịch khác.
          </Text>
        </PreviewCard>
      ) : null}

      <View style={s.source}>
        <Wallet size={20} color={colors.primary} />
        <View style={s.grow}>
          <Text style={s.caption}>Nguồn trích ví · Ví FinVault</Text>
          <Text style={s.strong}>
            {vm.availableBalanceLabel
              ? `Khả dụng: ${vm.availableBalanceLabel}`
              : 'Ví cá nhân đang hoạt động'}
          </Text>
        </View>
        <Text style={s.badge}>Ví cá nhân</Text>
      </View>

      <PreviewCard title="Người nhận">
        <TextField
          label="Số tài khoản (Số điện thoại) người nhận"
          placeholder="Nhập số tài khoản (số điện thoại)"
          value={vm.recipientQuery}
          disabled={vm.lockedByPendingTransfer || vm.lookupCooldownSeconds > 0}
          onChangeText={(val) => model.onRecipientQueryChange?.(val.replace(/\D/g, ''))}
          onBlur={() => {
            void model.onAutoLookup?.()
          }}
          onSubmitEditing={() => {
            void model.onAutoLookup?.()
          }}
          error={vm.recipientQueryError || undefined}
          keyboardType="number-pad"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="next"
        />

        {vm.lookupStatus === 'searching' ? (
          <View style={s.row}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={s.caption}>Đang tự động kiểm tra thông tin chủ tài khoản…</Text>
          </View>
        ) : null}

        {vm.lookupCooldownSeconds > 0 ? (
          <Text accessibilityRole="alert" style={localStyles.warningText}>
            Bạn đang thao tác quá nhanh. Vui lòng chờ {vm.lookupCooldownSeconds}s trước khi thử lại.
          </Text>
        ) : null}

        {vm.recipient ? (
          <View style={s.source}>
            <View style={s.smallAvatar}>
              <UserRound size={18} color={colors.primary} />
            </View>
            <View style={s.grow}>
              <Text style={s.caption}>Chủ tài khoản</Text>
              <Text style={s.strong}>{vm.recipient.maskedName}</Text>
              <Text style={s.caption}>STK: {vm.recipientQuery}</Text>
            </View>
            <ShieldCheck size={20} color={colors.primary} />
          </View>
        ) : null}

        {vm.lookupError ? (
          <Text accessibilityRole="alert" style={localStyles.errorText}>
            {vm.lookupError}
          </Text>
        ) : null}
      </PreviewCard>

      <PreviewCard>
        <View style={s.row}>
          <Text style={s.section}>Số tiền chuyển</Text>
          <Text style={s.caption}>Báo giá phí trực tiếp từ hệ thống</Text>
        </View>

        <AmountField
          centered
          label="Số tiền (VND)"
          value={vm.amount}
          onFocus={() => {
            void model.onAutoLookup?.()
          }}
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

        <TextField
          label="Lời nhắn tới người nhận"
          placeholder="Nhập nội dung chuyển tiền (tối đa 255 ký tự)"
          value={vm.note}
          multiline
          numberOfLines={3}
          disabled={vm.lockedByPendingTransfer}
          onChangeText={(val) => model.onNoteChange?.(val)}
          error={vm.noteError || undefined}
          maxLength={260}
        />

        {vm.quoteError ? (
          <Text accessibilityRole="alert" style={localStyles.errorText}>
            {vm.quoteError}
          </Text>
        ) : null}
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
      <View style={s.steps}>
        <Text style={s.caption}>① Người nhận & Số tiền</Text>
        <Text style={s.stepActive}>② Xác nhận báo giá</Text>
        <Text style={s.caption}>③ Nhập PIN</Text>
      </View>

      {isCheckoutUnknown ? (
        <PreviewCard title="Chưa xác định được kết quả giữ tiền">
          <Text accessibilityRole="alert" style={localStyles.warningText}>
            {vm.checkoutError ||
              'Kết nối bị gián đoạn khi khởi tạo giữ tiền. Bấm Thử lại để kiểm tra cùng giao dịch mà không tạo khoản mới.'}
          </Text>
        </PreviewCard>
      ) : (
        <PreviewCard
          soft={!isExpired}
          title={
            isExpired ? 'Báo giá giao dịch đã hết hạn' : 'Báo giá giao dịch có hiệu lực'
          }
        >
          <View style={s.row}>
            <Clock3 size={18} color={isExpired ? colors.error : colors.primary} />
            <Text style={[s.body, { flex: 1 }]}>
              {isExpired
                ? 'Thời hạn báo giá đã kết thúc. Vui lòng lấy lại báo giá trước khi xác nhận.'
                : `Hiệu lực còn lại: ${vm.remainingSeconds} giây`}
            </Text>
          </View>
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
        </PreviewCard>
      )}

      <PreviewCard title="Thông tin người nhận">
        <View style={s.row}>
          <View style={s.avatar}>
            <UserRound size={24} color={colors.primary} />
          </View>
          <View style={s.grow}>
            <Text style={s.strong}>{vm.recipientMaskedName}</Text>
            <Text style={s.caption}>Ví cá nhân FinVault</Text>
          </View>
        </View>
      </PreviewCard>

      <PreviewCard title="Hạch toán trừ ví">
        <View style={s.center}>
          <Send size={20} color={colors.primary} />
          <Text style={s.amount}>{vm.totalDebitLabel}</Text>
        </View>
        <PreviewRows rows={vm.rows} />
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
      <View style={s.steps}>
        <Text style={s.caption}>① Người nhận & Số tiền</Text>
        <Text style={s.caption}>② Xác nhận báo giá</Text>
        <Text style={s.stepActive}>③ Nhập PIN</Text>
      </View>

      <PreviewCard
        soft
        title={
          vm.phase === 'confirming' || vm.phase === 'checking'
            ? 'Đang xác nhận giao dịch'
            : vm.phase === 'pin-required'
              ? 'Yêu cầu xác thực mã PIN mới'
              : 'Đã khởi tạo khoản giữ tiền'
        }
      >
        <View style={s.row}>
          {vm.phase === 'confirming' || vm.phase === 'checking' ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <Clock3 size={18} color={colors.primary} />
          )}
          <Text style={[s.body, { flex: 1 }]}>
            {vm.phase === 'confirming'
              ? 'Đang gửi mã xác thực giao dịch lên máy chủ…'
              : vm.phase === 'checking'
                ? 'Đang đối soát kết quả thực thi giao dịch…'
                : vm.holdRemainingSeconds > 0
                  ? `Thời hạn giữ tiền còn lại: ${vm.holdRemainingSeconds} giây`
                  : 'Đang kiểm tra hiệu lực khoản giữ tiền trên máy chủ'}
          </Text>
        </View>
        {vm.errorMessage ? (
          <Text accessibilityRole="alert" style={localStyles.errorText}>
            {vm.errorMessage}
          </Text>
        ) : null}
      </PreviewCard>

      <PreviewCard title="Người thụ hưởng">
        <View style={s.row}>
          <View style={s.avatar}>
            <UserRound size={24} color={colors.primary} />
          </View>
          <View style={s.grow}>
            <Text style={s.strong}>{vm.recipientMaskedName}</Text>
            <Text style={s.caption}>Ví cá nhân FinVault</Text>
          </View>
        </View>
      </PreviewCard>

      <PreviewCard title="Chi tiết khoản cần xác thực">
        <View style={s.center}>
          <Send size={20} color={colors.primary} />
          <Text style={s.amount}>{vm.totalDebitLabel}</Text>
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
      ? Check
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
      <PreviewCard>
        <View style={s.center}>
          <View style={[localStyles.receiptIconCircle, { backgroundColor: badgeBg }]}>
            <StatusIcon size={32} color={iconColor} strokeWidth={2.2} />
          </View>
          <Text style={[localStyles.statusPill, { color: iconColor, backgroundColor: badgeBg }]}>
            {vm.badgeLabel}
          </Text>
          <Text style={s.section}>{vm.title}</Text>
          <Text style={s.amount}>{vm.amountHeadline}</Text>
          <Text style={[s.caption, { textAlign: 'center' }]}>{vm.message}</Text>
        </View>
      </PreviewCard>

      <PreviewCard title="Thông tin biên lai">
        <PreviewRows rows={vm.rows} />
      </PreviewCard>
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
          <Send size={20} color={colors.primary} />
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
  receiptIconCircle: {
    width: 64,
    height: 64,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusPill: {
    ...typography.label,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  footerText: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
})
