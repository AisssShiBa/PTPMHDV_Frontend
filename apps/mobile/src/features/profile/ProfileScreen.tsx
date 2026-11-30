import { useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { Bell, Camera, ChevronRight, FileImage, IdCard, KeyRound, LogOut, MonitorSmartphone, ShieldCheck } from 'lucide-react-native'
import type { ScaffoldNavigation } from '../../lib/featureScaffold'
import { Button } from '../../components/Button'
import { Screen } from '../../components/Screen'
import { ScreenHeader } from '../../components/ScreenHeader'
import { PreviewCard, PreviewFields, PreviewLayout } from '../../components/PreviewLayout'
import { PreviewScenario } from '../../components/PreviewScenario'
import { featureStyles as s } from '../../theme/featureStyles'
import { colors, typography } from '../../theme/tokens'
import { useProfilePreview } from './useProfilePreview'
import type { ProfileView } from './types'

type ProfileModel = ReturnType<typeof useProfilePreview>
export function ProfileScreen({ view, ...navigation }: { view: ProfileView } & ScaffoldNavigation) {
  const model = useProfilePreview(view)
  return <PreviewLayout model={model} navigation={navigation} title={view === 'account' ? 'Tài khoản' : 'Xác minh danh tính'} operation={view === 'kyc'} actionLabel="Gửi hồ sơ" scenarios={[
    { field: 'kycState', label: 'KYC', options: model.ui.kyc }, { field: 'accountTier', label: 'Cấp tài khoản', options: model.ui.tierCards.map((tier) => ({ value: tier.value, label: tier.label })) },
  ]}>{view === 'account' ? <AccountFrame model={model} actions={navigation.actions} /> : <KycFrame model={model} />}</PreviewLayout>
}

function AccountFrame({ model, actions }: { model: ProfileModel; actions: ScaffoldNavigation['actions'] }) {
  const [editing, setEditing] = useState(false)
  const [logout, setLogout] = useState(false)
  const tier = model.ui.tierCards.find((item) => item.value === model.draft.accountTier) ?? model.ui.tierCards[2]
  const menu = actions?.filter((item) => !item.label.includes('Danh mục') && !item.label.includes('Thử đăng nhập')) ?? []
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel="Chỉnh sửa hồ sơ" onPress={() => setEditing(true)} style={[s.card, local.profile]}>
      <View style={s.avatar}><Text style={s.strong}>A</Text></View><View style={s.grow}><View style={s.row}><Text style={s.section}>{model.ui.name.replace(' (mẫu)', '')}</Text><Text style={s.badge}>KYC {tier.label}</Text></View><Text style={s.caption}>{model.ui.email}</Text><Text style={s.caption}>SĐT: {model.ui.maskedPhone}</Text></View><ChevronRight size={18} color={colors.textMuted} />
    </Pressable>
    <PreviewCard title={`Hạn mức giao dịch (${tier.label})`}>
      <LimitRow label="Hạn mức theo từng lệnh" value={tier.perTransfer} /><LimitRow label="Hạn mức tối đa / ngày" value={tier.daily} /><LimitRow label="Hạn mức tối đa / tháng" value={tier.monthly} />
      <View style={s.row}><Text style={s.caption}>Dữ liệu định mức tài khoản mẫu</Text><Text style={s.badge}>Chi tiết cấp bậc</Text></View>
    </PreviewCard>
    <PreviewCard>{menu.map((item) => { const Icon = item.label.includes('KYC') ? IdCard : item.label.includes('PIN') ? KeyRound : item.label.includes('Thiết bị') ? MonitorSmartphone : Bell; return <Pressable key={item.label} accessibilityRole="button" onPress={item.onPress} style={s.menu}><View style={s.row}><View style={local.menuIcon}><Icon size={19} color={colors.primary} /></View><Text style={s.body}>{item.label.includes('KYC') ? 'Xác minh danh tính (KYC)' : item.label.includes('Thiết bị') ? 'Thiết bị đã đăng nhập' : item.label.includes('PIN') ? 'Đổi mã PIN 6 chữ số' : item.label}</Text></View><ChevronRight size={15} color={colors.textMuted} /></Pressable> })}</PreviewCard>
    <Pressable accessibilityRole="button" onPress={() => setLogout(true)} style={local.logout}><LogOut size={20} color={colors.error} /><Text style={local.logoutText}>Đăng xuất</Text></Pressable>
    <Modal visible={editing} animationType="slide" onRequestClose={() => setEditing(false)}><Screen header={<ScreenHeader title="Thông tin cá nhân" onBack={() => setEditing(false)} />} footer={<View style={local.footer}><Button label="Lưu hồ sơ" disabled /></View>}><PreviewCard><PreviewFields model={model} initialValues={model.ui.initial} /></PreviewCard></Screen></Modal>
    <Modal visible={logout} transparent animationType="fade" onRequestClose={() => setLogout(false)}><View style={local.overlay}><View style={s.card}><Text style={s.section}>Đăng xuất tài khoản</Text><Text style={s.body}>Bạn có chắc chắn muốn rời bản mẫu để mở màn đăng nhập?</Text><Button label="Đăng xuất" onPress={() => { setLogout(false); actions?.find((item) => item.label.includes('Thử đăng nhập'))?.onPress() }} /><Button label="Hủy" variant="secondary" onPress={() => setLogout(false)} /></View></View></Modal>
  </>
}

function LimitRow({ label, value }: { label: string; value: string }) {
  return <View style={s.row}><Text style={s.caption}>{label}</Text><Text style={s.body}>{value}</Text></View>
}

function KycFrame({ model }: { model: ProfileModel }) {
  const state = model.draft.kycState ?? 'draft'
  const ready = state === 'ready'
  const showForm = ['draft', 'ready', 'file-error', 'permission', 'rejected'].includes(state)
  return <>
    <PreviewCard title="Lộ trình nâng cấp tài khoản"><View style={local.roadmap}>{model.ui.tierCards.map((tier, index) => <View key={tier.value} style={local.step}><View style={[local.stepCircle, index === 0 && local.currentStep]}><Text style={index === 0 ? local.white : s.muted}>{index}</Text></View><Text style={s.caption}>{tier.label}</Text><Text style={s.caption}>{index === 0 ? 'Hiện tại' : index === 1 ? 'CCCD 2 mặt' : 'Quản trị duyệt'}</Text></View>)}</View></PreviewCard>
    <View style={s.row}><Text style={s.section}>Hạn mức giao dịch theo cấp</Text><Text style={s.caption}>Dữ liệu hệ thống mẫu</Text></View>
    {model.ui.tierCards.map((tier, index) => <View key={tier.value} style={[s.card, index === 0 && local.activeTier]}><View style={s.row}><View style={s.row}><ShieldCheck size={18} color={colors.primary} /><Text style={s.section}>Tài khoản {tier.label}</Text></View><Text style={s.badge}>{index === 0 ? 'Cấp hiện tại' : index === 1 ? 'Mục tiêu' : 'Nâng cao'}</Text></View><Text style={s.caption}>{tier.description}</Text><View style={local.limits}><LimitTile label="Mỗi lần" value={tier.perTransfer} /><LimitTile label="Mỗi ngày" value={tier.daily} /><LimitTile label="Mỗi tháng" value={tier.monthly} /></View></View>)}
    <PreviewScenario model={model} variants={model.ui.kyc} field="kycState" />
    {showForm ? <PreviewCard title="Nộp hồ sơ CCCD để lên Cấp 1"><PreviewFields model={model} />{model.ui.uploadSides.map((side) => <View key={side.value} style={s.compact}><Text style={s.section}>{side.label} CCCD *</Text><View style={s.upload}><FileImage size={30} color={colors.textMuted} /><Text style={s.caption}>{ready ? 'Ảnh mẫu đã sẵn sàng' : 'Tải ảnh căn cước (JPEG/PNG ≤5 MiB)'}</Text><View style={s.row}><Camera size={16} color={colors.primary} /><Text style={s.strong}>Chụp ảnh</Text><FileImage size={16} color={colors.primary} /><Text style={s.strong}>Thư viện</Text></View></View></View>)}<Text style={s.caption}>Định dạng JPEG hoặc PNG, tối đa 5 MiB mỗi ảnh. Chụp rõ bốn góc, không lóa và không che khuất thông tin.</Text></PreviewCard> : null}
  </>
}

function LimitTile({ label, value }: { label: string; value: string }) {
  return <View style={local.limitTile}><Text style={s.caption}>{label}</Text><Text style={local.limitValue}>{value}</Text></View>
}

const local = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  menuIcon: { width: 30, height: 30, borderRadius: 8, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  logout: { minHeight: 54, borderRadius: 16, backgroundColor: colors.errorBackground, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  logoutText: { ...typography.button, color: colors.error },
  footer: { padding: 16 },
  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: 24 },
  roadmap: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 8 },
  step: { alignItems: 'center', gap: 5 },
  stepCircle: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.disabled, alignItems: 'center', justifyContent: 'center' },
  currentStep: { backgroundColor: colors.primary },
  white: { ...typography.label, color: colors.primaryForeground },
  activeTier: { borderColor: colors.primary },
  limits: { flexDirection: 'row', gap: 5 },
  limitTile: { flex: 1, borderRadius: 8, backgroundColor: colors.background, padding: 7, gap: 4 },
  limitValue: { ...typography.caption, fontSize: 10, color: colors.text, fontFamily: 'BeVietnamPro-SemiBold' },
})
