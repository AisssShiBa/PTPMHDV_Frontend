import type { ScaffoldNavigation } from '../../lib/featureScaffold'
import { Text, View } from 'react-native'
import { Wallet, Landmark, CircleCheck, ShieldCheck } from 'lucide-react-native'
import { AmountField } from '../../components/AmountField'
import { Button } from '../../components/Button'
import { PreviewCard, PreviewChoices, PreviewLayout, PreviewRows } from '../../components/PreviewLayout'
import { PreviewResult } from '../../components/PreviewResult'
import { PreviewScenario } from '../../components/PreviewScenario'
import { featureStyles as s } from '../../theme/featureStyles'
import { colors } from '../../theme/tokens'
import { useFundingPreview } from './useFundingPreview'
import type { FundingView } from './types'

export function FundingScreen({ view, ...navigation }: { view: FundingView } & ScaffoldNavigation) {
  const model = useFundingPreview(view)
  return (
    <PreviewLayout model={model} navigation={navigation} showActions operation={view === 'topup' || view === 'cashout'} title={view === 'cashout-result' ? 'Lệnh rút tiền mô phỏng' : model.page.title} actionLabel={view === 'topup' ? 'Tiếp tục với VNPAY Sandbox' : 'Xác nhận và nhập PIN'} actionDisabled={Boolean(model.draft.formState && model.draft.formState !== 'ready')} footer={view.includes('result') ? <><Button label={view === 'cashout-result' ? 'Kiểm tra trạng thái lệnh rút' : 'Kiểm tra trạng thái'} onPress={model.onCheckStatus} /><Button label="Về trang chủ" variant="secondary" onPress={navigation.actions?.find((action) => action.label.includes('Về Ví'))?.onPress ?? navigation.onBack} /></> : undefined} scenarios={[
      { field: 'formState', label: 'Nhập tiền', options: model.ui.formStates },
      { field: 'resultVariant', label: 'Kết quả', options: view === 'topup-result' ? model.ui.topupResults : model.ui.cashoutResults },
    ]}>
      {view === 'topup' || view === 'cashout' ? <FundingForm model={model} cashout={view === 'cashout'} />
        : <><PreviewResult model={model} variants={view === 'topup-result' ? model.ui.topupResults : model.ui.cashoutResults} details={view === 'topup-result'} />{view === 'cashout-result' ? <CashoutReceipt model={model} /> : null}</>}
    </PreviewLayout>
  )
}

type FundingModel = ReturnType<typeof useFundingPreview>

function CashoutReceipt({ model }: { model: FundingModel }) {
  const selected = model.ui.cashoutResults.find((item) => item.value === model.draft.resultVariant)?.value ?? 'creating'
  const balances = Object.entries(model.ui.payoutBalances).find(([key]) => key === selected)?.[1]
  return <><PayoutProgress model={model} /><PreviewCard title="Biến động số dư & hạch toán ví"><PreviewRows rows={balances} /></PreviewCard><PreviewCard title="Chi tiết lệnh rút mô phỏng"><PreviewRows rows={model.ui.cashoutReceipt} /></PreviewCard></>
}

function FundingForm({ model, cashout }: { model: FundingModel; cashout: boolean }) {
  const initial = { ...model.ui.initial, amount: cashout ? model.ui.cashoutAmount : model.ui.initial.amount }
  return (
    <>
      {cashout ? <View style={s.warningCard}><Text style={s.caption}>Chức năng mô phỏng cho đồ án học tập. Không liên kết ngân hàng thật và không chuyển tiền thật.</Text></View> : null}
      <View style={s.source}><Wallet size={22} color={colors.primary} /><View style={s.grow}><Text style={s.caption}>Số dư khả dụng ví</Text><Text style={s.strong}>{model.ui.available}</Text></View><Text style={s.badge}>Ví cá nhân</Text></View>
      <PreviewScenario model={model} variants={cashout ? model.ui.formStates : model.ui.formStates.filter((item) => item.value !== 'balance')} field="formState" />
      {cashout ? <View style={s.compact}><View style={s.row}><Text style={s.section}>Tài khoản nhận</Text><Text style={s.badge}>Mô phỏng</Text></View><View style={s.source}><Landmark size={24} color={colors.primary} /><View style={s.grow}><Text style={s.strong}>Ngân hàng Thử nghiệm SimBank</Text><Text style={s.caption}>{model.ui.initial.destination}</Text></View><CircleCheck size={18} color={colors.primary} /></View></View> : null}
      <View style={s.column}>
        <AmountField centered label={cashout ? 'Số tiền rút (VND)' : 'Số tiền cần nạp (VND)'} hint={cashout ? 'Miễn phí thử nghiệm' : '10.000–100.000.000 ₫'} value={model.draft.amount ?? initial.amount} onChange={(value) => model.setField('amount', value)} />
        <PreviewChoices options={cashout ? model.ui.cashoutAmounts : model.ui.topupAmounts} value={model.draft.amount ?? initial.amount} onChange={(value) => model.setField('amount', value)} />
        <Text style={s.caption}>{cashout ? 'Số tiền rút phải là số nguyên dương, tuân thủ số dư khả dụng và hạn mức trong ngày.' : 'Khoảng tiền nạp cho phép: 10.000–100.000.000 ₫. Các hạn mức tài khoản vẫn được áp dụng.'}</Text>
      </View>
      {cashout ? <PreviewCard title="Tóm tắt giao dịch"><PreviewRows rows={model.ui.cashoutSummary} /></PreviewCard>
        : <View style={s.column}><View style={s.row}><Text style={s.section}>Phương thức nạp tiền</Text><Text style={s.badge}>VNPAY SANDBOX</Text></View><View style={s.source}><Landmark size={28} color={colors.primary} /><View style={s.grow}><Text style={s.strong}>Cổng VNPAY</Text><Text style={s.caption}>Môi trường thử nghiệm sandbox</Text><Text style={s.caption}>Thanh toán qua cổng VNPAY thử nghiệm.</Text></View><ShieldCheck size={20} color={colors.primary} /></View><PreviewRows rows={[{ label: 'Phí nạp tiền', value: 'Miễn phí' }]} /></View>}
    </>
  )
}

function PayoutProgress({ model }: { model: FundingModel }) {
  const index = model.ui.cashoutResults.findIndex((item) => item.value === model.draft.resultVariant)
  const step = index < 0 ? 0 : Math.min(index, 3)
  return (
    <PreviewCard title="Tiến trình hạch toán mẫu">
      {model.ui.payoutSteps.map((label, position) => <View key={label} style={s.source}><View style={s.smallAvatar}><Text style={position <= step ? s.strong : s.muted}>{position + 1}</Text></View><View style={s.grow}><Text style={position <= step ? s.strong : s.muted}>{label}</Text><Text style={s.caption}>{position < step ? 'Hoàn tất' : position === step ? 'Đang xử lý' : 'Chưa đến'}</Text></View></View>)}
    </PreviewCard>
  )
}
