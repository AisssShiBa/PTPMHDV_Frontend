import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { BadgePercent, Droplets, ReceiptText, Search, Smartphone, Wifi, Zap } from 'lucide-react-native'
import type { ScaffoldNavigation } from '../../lib/featureScaffold'
import { Button } from '../../components/Button'
import { PreviewCard, PreviewLayout, PreviewRows } from '../../components/PreviewLayout'
import { PreviewResult } from '../../components/PreviewResult'
import { PreviewScenario } from '../../components/PreviewScenario'
import { featureStyles as s } from '../../theme/featureStyles'
import { colors, typography } from '../../theme/tokens'
import { useUtilitiesPreview } from './useUtilitiesPreview'
import type { UtilitiesView } from './types'

type UtilityModel = ReturnType<typeof useUtilitiesPreview>
export function UtilitiesScreen({ view, origin, ...navigation }: { view: UtilitiesView; origin?: 'telco' | 'bill' } & ScaffoldNavigation) {
  const model = useUtilitiesPreview(view, origin)
  return <PreviewLayout model={model} navigation={navigation} showActions title={view === 'result' ? 'Kết quả tiện ích' : 'Tiện ích'} operation={view !== 'result'} actionLabel={view === 'bill' ? `Thanh toán ${model.ui.billAmount} và nhập PIN` : 'Thanh toán và nhập PIN'} actionDisabled={view === 'phone' ? Boolean(model.draft.phoneState && model.draft.phoneState !== 'ready') : Boolean(model.draft.billState && model.draft.billState !== 'due')} headerRight={view !== 'result' ? <Text style={s.caption}>Ví: {model.ui.available}</Text> : undefined} scenarios={[
    { field: 'phoneState', label: 'Nạp điện thoại', options: model.ui.phoneStates }, { field: 'billState', label: 'Hóa đơn', options: model.ui.billStates }, { field: 'resultVariant', label: 'Kết quả', options: model.ui.results },
  ]}>
    {view !== 'result' ? <View style={local.tabs}>{[{ value: 'phone', label: 'Nạp điện thoại', icon: Smartphone }, { value: 'bill', label: 'Hóa đơn', icon: ReceiptText }].map((tab) => <Pressable key={tab.value} accessibilityRole="button" accessibilityState={{ selected: view === tab.value }} onPress={() => navigation.actions?.find((action) => action.label === tab.label)?.onPress()} style={[local.tab, view === tab.value && local.activeTab]}><tab.icon size={16} color={view === tab.value ? colors.primary : colors.textMuted} /><Text style={view === tab.value ? s.strong : s.muted}>{tab.label}</Text></Pressable>)}</View> : null}
    {view === 'phone' ? <PhoneFrame model={model} /> : view === 'bill' ? <BillFrame model={model} /> : <PreviewResult model={model} variants={model.ui.results} />}
  </PreviewLayout>
}

function PhoneFrame({ model }: { model: UtilityModel }) {
  const amount = model.draft.amount ?? model.ui.initial.amount
  const price = model.ui.prices.find((item) => item.value === amount)
  const carrier = model.draft.carrier ?? 'viettel'
  return <>
    <PreviewCard><View style={s.row}><Text style={s.caption}>SỐ ĐIỆN THOẠI NẠP</Text><Text style={s.badge}>Nhà mạng mô phỏng</Text></View><View style={local.input}><Smartphone size={18} color={colors.textMuted} /><TextInput accessibilityLabel="Số điện thoại nạp" value={model.draft.phone ?? model.ui.initial.phone} onChangeText={(value) => model.setField('phone', value)} keyboardType="phone-pad" style={local.textInput} /></View><Text style={s.caption}>Hỗ trợ dạng 09… hoặc +84…</Text></PreviewCard>
    <PreviewScenario model={model} variants={model.ui.phoneStates} field="phoneState" />
    <Text style={local.sectionLabel}>NHÀ MẠNG VIỄN THÔNG</Text>
    <View style={local.tiles}>{model.ui.carriers.map((item) => <Pressable key={item.value} accessibilityRole="button" accessibilityState={{ selected: carrier === item.value }} onPress={() => model.setField('carrier', item.value)} style={[local.tile, carrier === item.value && local.selected]}><Text style={s.strong}>{item.label}</Text><Text style={local.tiny}>Chiết khấu 3%</Text></Pressable>)}</View>
    <View style={s.row}><Text style={local.sectionLabel}>CHỌN MỆNH GIÁ NẠP</Text><Text style={s.badge}>Nạp trực tiếp</Text></View>
    <View style={local.tiles}>{model.ui.prices.map((item) => <Pressable key={item.value} accessibilityRole="button" accessibilityState={{ selected: amount === item.value }} onPress={() => model.setField('amount', item.value)} style={[local.tile, amount === item.value && local.selected]}><Text style={local.tiny}>Mệnh giá</Text><Text style={local.tileAmount}>{item.label}</Text><Text style={local.tiny}>Trả: {item.paidLabel}</Text></Pressable>)}</View>
    <View style={s.source}><BadgePercent size={20} color={colors.primary} /><Text style={s.caption}>Chiết khấu 3% (giả lập)</Text></View>
    {price ? <PreviewCard title="Tóm tắt thanh toán"><PreviewRows rows={[{ label: 'Số dư ví', value: model.ui.available }, { label: 'Mệnh giá nạp vào điện thoại', value: price.label }, { label: 'Số tiền thực trả ví', value: price.paidLabel }]} /></PreviewCard> : null}
  </>
}

function BillFrame({ model }: { model: UtilityModel }) {
  const shown = model.draft.billPreview !== 'hidden'
  const due = (model.draft.billState ?? 'due') === 'due'
  const provider = model.draft.provider ?? 'EVN'
  return <>
    <Text style={local.sectionLabel}>LOẠI DỊCH VỤ HÓA ĐƠN</Text>
    <View style={local.tiles}>{model.ui.providers.map((item, index) => { const Icon = [Zap, Droplets, Wifi][index]; return <Pressable key={item.value} accessibilityRole="button" accessibilityState={{ selected: provider === item.value }} onPress={() => { model.setField('provider', item.value); model.setField('billPreview', 'hidden') }} style={[local.tile, provider === item.value && local.selected]}><Icon size={22} color={colors.primary} /><Text style={s.strong}>{item.label}</Text><Text style={local.tiny}>Mô phỏng</Text></Pressable> })}</View>
    <PreviewCard><Text style={local.sectionLabel}>MÃ KHÁCH HÀNG / HỢP ĐỒNG</Text><View style={local.input}><ReceiptText size={18} color={colors.textMuted} /><TextInput accessibilityLabel="Mã khách hàng" value={model.draft.customerCode ?? model.ui.initial.customerCode} onChangeText={(value) => model.setField('customerCode', value)} style={local.textInput} /></View><Button label="Tra cứu hóa đơn" variant="secondary" onPress={() => { model.setField('provider', 'EVN'); model.setField('billPreview', 'shown') }} /></PreviewCard>
    {shown ? <><PreviewScenario model={model} variants={model.ui.billStates} field="billState" />{due ? <PreviewCard><View style={s.row}><View style={s.row}><Search size={16} color={colors.primary} /><Text style={s.section}>Thông tin hóa đơn</Text></View><Text style={s.badge}>Chờ thanh toán</Text></View><PreviewRows rows={model.ui.billRows.filter((row) => !row.label.includes('Số tiền'))} /><View style={s.divider} /><Text style={s.caption}>Số tiền cần thanh toán</Text><Text style={s.amount}>{model.ui.billAmount}</Text><Text style={s.caption}>Phí: 0 ₫ · Dữ liệu mô phỏng</Text></PreviewCard> : null}</> : null}
  </>
}

const local = StyleSheet.create({
  tabs: { flexDirection: 'row', padding: 4, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  tab: { flex: 1, minHeight: 40, flexDirection: 'row', gap: 6, justifyContent: 'center', alignItems: 'center', borderRadius: 8 },
  activeTab: { backgroundColor: colors.primarySoft },
  input: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 10 },
  textInput: { ...typography.body, fontSize: 16, color: colors.text, flex: 1, minHeight: 46 },
  sectionLabel: { ...typography.caption, fontSize: 10, fontFamily: 'BeVietnamPro-SemiBold', color: colors.textMuted },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexBasis: '30%', flexGrow: 1, minHeight: 78, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: 12, padding: 9, alignItems: 'center', justifyContent: 'center', gap: 5 },
  selected: { borderColor: colors.primary, backgroundColor: colors.primarySoft, borderWidth: 1.5 },
  tiny: { ...typography.caption, fontSize: 9, lineHeight: 13, color: colors.textMuted },
  tileAmount: { ...typography.label, fontFamily: 'BeVietnamPro-Bold', color: colors.text },
})
