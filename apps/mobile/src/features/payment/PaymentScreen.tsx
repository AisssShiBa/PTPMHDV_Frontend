import type { FeatureScaffoldModel, ScaffoldNavigation } from '../../lib/featureScaffold'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { Clock3, Send, ShieldCheck, UserRound, Wallet } from 'lucide-react-native'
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
import { colors, spacing, typography } from '../../theme/tokens'
import { usePaymentPreview, type PaymentPreviewModel } from './usePaymentPreview'
import type { P2pQuoteHandoff, PaymentView } from './types'

export type PaymentScreenProps = {
  view: PaymentView
  origin?: 'merchant'
  onSubmitQuote?: (handoff: P2pQuoteHandoff) => void
} & ScaffoldNavigation

export function PaymentScreen({
  view,
  origin,
  onSubmitQuote,
  ...navigation
}: PaymentScreenProps) {
  const model = usePaymentPreview(view, origin, { onSubmitQuote })

  // Live authenticated P2P flow for Step 1 (transfer) & Step 2 (quote)
  if (model.isLive && (view === 'transfer' || view === 'quote')) {
    return (
      <LivePaymentFlowScreen
        view={view}
        model={model}
        hasSubmitCallback={Boolean(onSubmitQuote)}
        navigation={navigation}
      />
    )
  }

  // Preview mode (and unlinked confirm/result preview frames) preserves 100% fixture behavior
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
  view,
  model,
  hasSubmitCallback,
  navigation,
}: {
  view: 'transfer' | 'quote'
  model: PaymentPreviewModel
  hasSubmitCallback: boolean
  navigation: ScaffoldNavigation
}) {
  const transferVm = model.liveTransfer
  const quoteVm = model.liveQuote

  const footer =
    view === 'transfer' && transferVm ? (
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
    ) : view === 'quote' && quoteVm ? (
      <View style={localStyles.footerBar}>
        {!hasSubmitCallback && quoteVm.state === 'valid' ? (
          <Text style={localStyles.pendingIntegrationHint}>
            Bước xác thực giao dịch bằng PIN sẽ được kết nối ở bản cập nhật tiếp theo.
          </Text>
        ) : null}
        <Button
          label="Xác nhận và nhập PIN"
          disabled={!quoteVm.canSubmitQuote}
          onPress={() => model.onConfirmQuote?.()}
        />
      </View>
    ) : undefined

  return (
    <Screen
      avoidKeyboard
      contentContainerStyle={localStyles.content}
      testID={view === 'transfer' ? 'payment-transfer-live' : 'payment-quote-live'}
      header={
        <ScreenHeader
          title={view === 'transfer' ? 'Chuyển tiền' : 'Xác nhận chuyển tiền'}
          onBack={navigation.onBack}
          centered={Boolean(navigation.onBack)}
          badge={false}
        />
      }
      footer={footer}
    >
      {view === 'transfer' && transferVm ? (
        <LiveTransferEntry model={model} vm={transferVm} />
      ) : null}
      {view === 'quote' && quoteVm ? (
        <LiveQuoteReview
          model={model}
          vm={quoteVm}
          onBack={navigation.onBack}
        />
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

      <View style={s.source}>
        <Wallet size={20} color={colors.primary} />
        <View style={s.grow}>
          <Text style={s.caption}>Nguồn trích ví · Ví FinVault</Text>
          <Text style={s.strong}>
            {vm.availableBalanceLabel ? `Khả dụng: ${vm.availableBalanceLabel}` : 'Ví cá nhân đang hoạt động'}
          </Text>
        </View>
        <Text style={s.badge}>Ví cá nhân</Text>
      </View>

      <PreviewCard title="Người nhận">
        <TextField
          label="Email hoặc số điện thoại FinVault"
          placeholder="Nhập chính xác email hoặc số điện thoại"
          value={vm.recipientQuery}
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
          <View style={s.source}>
            <View style={s.smallAvatar}>
              <UserRound size={18} color={colors.primary} />
            </View>
            <View style={s.grow}>
              <Text style={s.strong}>{vm.recipient.maskedName}</Text>
              <Text style={s.caption}>Ví cá nhân FinVault · Đã xác minh</Text>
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
          label="Số tiền (VND)"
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

        <TextField
          label="Lời nhắn (tùy chọn)"
          placeholder="Nhập nội dung chuyển tiền (tối đa 255 ký tự)"
          value={vm.note}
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

  return (
    <>
      <View style={s.steps}>
        <Text style={s.caption}>① Người nhận & Số tiền</Text>
        <Text style={s.stepActive}>② Xác nhận báo giá</Text>
        <Text style={s.caption}>③ Nhập PIN</Text>
      </View>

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
  footerText: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
})
