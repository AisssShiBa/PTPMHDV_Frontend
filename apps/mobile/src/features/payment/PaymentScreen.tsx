import type { ScaffoldNavigation } from '../../lib/featureScaffold'
import { ActivityIndicator, Text, View } from 'react-native'
import { Send, UserRound, ShieldCheck, Wallet, Clock3 } from 'lucide-react-native'
import { AmountField } from '../../components/AmountField'
import { Button } from '../../components/Button'
import { PreviewCard, PreviewChoices, PreviewFields, PreviewLayout, PreviewRows } from '../../components/PreviewLayout'
import { PreviewResult } from '../../components/PreviewResult'
import { PreviewScenario } from '../../components/PreviewScenario'
import { featureStyles as s } from '../../theme/featureStyles'
import { colors } from '../../theme/tokens'
import { usePaymentPreview } from './usePaymentPreview'
import type { PaymentView } from './types'

export function PaymentScreen({ view, origin, ...navigation }: { view: PaymentView; origin?: 'merchant' } & ScaffoldNavigation) {
  const model = usePaymentPreview(view, origin)
  return (
    <PreviewLayout model={model} navigation={navigation} showActions operation={view !== 'result'} title={view === 'result' ? 'FinVault' : view === 'transfer' ? 'Chuyển tiền' : 'Xác nhận giao dịch'} actionDisabled={view === 'transfer' ? Boolean(model.draft.formState && model.draft.formState !== 'ready') || Boolean(model.draft.lookup && model.draft.lookup !== 'found') : model.draft.quoteState === 'expired'} actionLabel={view === 'transfer' ? 'Tiếp tục (Bước 2: Xác nhận)' : 'Xác nhận và nhập PIN'} scenarios={[
      { field: 'formState', label: 'Nhập tiền', options: model.ui.formStates }, { field: 'lookup', label: 'Tra cứu', options: model.ui.lookup },
      { field: 'quoteState', label: 'Báo giá', options: model.ui.quotes }, { field: 'resultVariant', label: 'Kết quả', options: model.ui.results },
    ]}>
      {view === 'transfer' ? <TransferEntry model={model} />
        : view === 'result' ? <PreviewResult model={model} variants={model.ui.results} />
          : <TransferReview model={model} confirm={view === 'confirm'} />}
    </PreviewLayout>
  )
}

type PaymentModel = ReturnType<typeof usePaymentPreview>

function TransferEntry({ model }: { model: PaymentModel }) {
  const lookup = model.draft.lookup ?? 'found'
  return (
    <>
      <View style={s.steps}><Text style={s.stepActive}>① Người nhận & Số tiền</Text><Text style={s.caption}>② Xác nhận</Text><Text style={s.caption}>③ Nhập PIN</Text></View>
      <PreviewScenario model={model} variants={model.ui.formStates} field="formState" />
      <View style={s.source}><Wallet size={20} color={colors.primary} /><View style={s.grow}><Text style={s.caption}>Nguồn trích ví · Ví FinVault</Text><Text style={s.strong}>{model.ui.source[1].value}</Text></View><Text style={s.badge}>Ví cá nhân</Text></View>
      <PreviewCard title="Người nhận">
        <PreviewFields model={model} ids={['recipient']} initialValues={model.ui.initial} />
        {lookup === 'found' ? <View style={s.source}><View style={s.smallAvatar}><UserRound size={18} color={colors.primary} /></View><View style={s.grow}><Text style={s.strong}>{model.ui.recipientName}</Text><Text style={s.caption}>Ví cá nhân FinVault</Text></View><ShieldCheck size={20} color={colors.primary} /></View>
          : lookup === 'searching' ? <ActivityIndicator accessibilityLabel="Đang tìm người nhận mẫu" color={colors.primary} />
            : <Text accessibilityRole="alert" style={s.muted}>{lookup === 'limited' ? 'Tạm giới hạn tra cứu. Thử lại sau (mẫu).' : 'Không tìm thấy người nhận (mẫu).'}</Text>}
      </PreviewCard>
      <PreviewCard>
        <View style={s.row}><Text style={s.section}>Số tiền chuyển</Text><Text style={s.caption}>Phí: {model.ui.feeLabel} · Đã báo giá</Text></View>
        <AmountField label="Số tiền (VND)" value={model.draft.amount ?? model.ui.initial.amount} onChange={(value) => model.setField('amount', value)} />
        <PreviewChoices options={model.ui.amounts} value={model.draft.amount ?? model.ui.initial.amount} onChange={(value) => model.setField('amount', value)} />
        <PreviewFields model={model} ids={['note']} initialValues={model.ui.initial} />
      </PreviewCard>
    </>
  )
}

function TransferReview({ model, confirm }: { model: PaymentModel; confirm: boolean }) {
  const quote = model.draft.quoteState ?? 'valid'
  return (
    <>
      <PreviewCard soft title={quote === 'expired' ? 'Báo giá giao dịch đã hết hạn' : quote === 'changed' ? 'Báo giá giao dịch đã thay đổi' : 'Báo giá giao dịch có hiệu lực'}>
        <View style={s.row}><Clock3 size={18} color={colors.primary} /><Text style={s.body}>{quote === 'valid' ? 'Báo giá giao dịch có hiệu lực · Mẫu' : 'Vui lòng lấy lại báo giá trước khi xác nhận.'}</Text></View>
        {quote !== 'valid' ? <Button label="Khôi phục báo giá mẫu" onPress={() => model.setField('quoteState', 'valid')} /> : null}
      </PreviewCard>
      <PreviewCard title="Thông tin người nhận"><View style={s.row}><View style={s.avatar}><UserRound size={24} color={colors.primary} /></View><Text style={s.strong}>{model.ui.recipientName}</Text></View></PreviewCard>
      <PreviewCard title={confirm ? 'Thông tin cần xác thực' : 'Hạch toán trừ ví'}><View style={s.center}><Send size={20} color={colors.primary} /><Text style={s.amount}>{model.ui.quoteAmount}</Text></View><PreviewRows rows={model.page.rows?.filter((row) => !row.label.includes('Người nhận'))} /></PreviewCard>
      <View style={s.source}><ShieldCheck size={22} color={colors.primary} /><Text style={[s.caption, { flex: 1 }]}>Giao dịch yêu cầu xác thực bằng mã PIN 6 số. Kiểm tra kỹ thông tin người thụ hưởng trước khi tiếp tục.</Text></View>
    </>
  )
}
