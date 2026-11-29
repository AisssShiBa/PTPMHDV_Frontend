import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Camera, CameraOff, CircleCheck, Clock3, Flashlight, Image, Monitor, QrCode, ShieldCheck, Store, X } from 'lucide-react-native'
import type { ScaffoldNavigation } from '../../lib/featureScaffold'
import { Button } from '../../components/Button'
import { Screen } from '../../components/Screen'
import { PreviewCard, PreviewLayout, PreviewRows } from '../../components/PreviewLayout'
import { PreviewInspector } from '../../components/PreviewInspector'
import { PreviewScenario } from '../../components/PreviewScenario'
import { featureStyles as s } from '../../theme/featureStyles'
import { colors, typography } from '../../theme/tokens'
import { useQrPreview } from './useQrPreview'
import type { QrView } from './types'

type QrModel = ReturnType<typeof useQrPreview>
export function QrScreen({ view, ...navigation }: { view: QrView } & ScaffoldNavigation) {
  const model = useQrPreview(view)
  if (view === 'scan') return <ScanFrame model={model} navigation={navigation} />
  if (view === 'login-confirm') return <WebLoginFrame model={model} navigation={navigation} />
  return <PreviewLayout model={model} navigation={navigation} title={view === 'permission' ? 'Quyền truy cập camera' : 'Xác nhận thanh toán'} operation actionLabel={view === 'permission' ? 'Cho phép truy cập máy ảnh' : 'Xác nhận và nhập PIN'} scenarios={[{ field: 'previewVariant', label: 'QR', options: view === 'permission' ? model.ui.permissions : model.ui.confirmations }]}>
    {view === 'permission' ? <CameraPermission model={model} /> : <MerchantFrame model={model} />}
  </PreviewLayout>
}

function ScanFrame({ model, navigation }: { model: QrModel; navigation: ScaffoldNavigation }) {
  const [inspect, setInspect] = useState(false)
  return <Screen scrollable={false} padded={false} avoidKeyboard={false} statusBarStyle="light-content" style={local.cameraScreen} edges={['top','left','right','bottom']} contentContainerStyle={local.fill}>
    <View style={local.darkHeader}><Pressable accessibilityRole="button" accessibilityLabel="Đóng quét QR" onPress={navigation.onBack} style={local.iconButton}><X size={22} color={colors.primaryForeground} /></Pressable><Pressable onLongPress={() => setInspect(true)}><Text style={local.cameraTitle}>FinVault Lens · Quét mã</Text></Pressable><View style={local.iconButton}><Flashlight size={20} color={colors.primaryForeground} /></View></View>
    <View style={local.scanBody}><View style={local.scanFrame}><QrCode size={110} color={colors.textMuted} opacity={0.25} strokeWidth={1} /><View style={local.scanLine} /></View><Text style={local.cameraTitle}>Đưa mã QR vào khung để quét</Text><Text style={local.cameraCaption}>Hỗ trợ QR thanh toán hoặc đăng nhập FinVault Web</Text><Text style={local.cameraCaption}>Mô phỏng · Camera chưa mở</Text><PreviewScenario model={model} variants={model.ui.states} /></View>
    <View style={local.gallery}><Image size={18} color={colors.primaryForeground} /><Text style={local.cameraCaption}>Chọn ảnh QR từ thư viện</Text></View><Text style={local.darkFooter}>FinVault · Đồ án mô phỏng ví điện tử</Text>
    <PreviewInspector visible={inspect} onClose={() => setInspect(false)} model={model} groups={[{ field: 'previewVariant', label: 'Quét QR', options: model.ui.states }]} actions={navigation.actions} />
  </Screen>
}

function MerchantFrame({ model }: { model: QrModel }) {
  const data = model.ui.merchant
  return <>
    <View style={s.row}><View style={s.source}><Clock3 size={15} color={colors.primary} /><Text style={s.caption}>Phiên mẫu · 04:32</Text></View><Text style={s.caption}>QR mẫu · 01:45</Text></View>
    <PreviewScenario model={model} variants={model.ui.confirmations} />
    <PreviewCard>
      <View style={s.source}><QrCode size={18} color={colors.primary} /><Text style={s.strong}>Thanh toán quét mã QR tại bàn</Text></View>
      <Text style={s.caption}>Đơn vị thụ hưởng</Text><View style={s.row}><Store size={26} color={colors.primary} /><View style={s.grow}><Text style={s.section}>{model.page.rows?.[0]?.value}</Text><Text style={s.caption}>Mã đơn vị: {data.code}</Text></View><CircleCheck size={18} color={colors.primary} /></View>
      <View style={[s.softCard, { alignItems: 'center' }]}><Text style={s.caption}>Tổng tiền cần thanh toán</Text><Text style={local.merchantAmount}>{data.amount}</Text><Text style={s.caption}>Phí giao dịch: {data.fee}</Text></View>
      <Text style={s.caption}>Nội dung / Ghi chú</Text><Text style={s.body}>{data.note}</Text>
      <PreviewRows rows={[{ label: 'Nguồn tiền trích nợ', value: 'Ví cá nhân FinVault' }, { label: 'Số dư khả dụng', value: data.available }, { label: 'Số dư dự kiến sau trừ', value: data.balanceAfter }]} />
    </PreviewCard>
    <View style={s.source}><ShieldCheck size={22} color={colors.primary} /><Text style={[s.caption, { flex: 1 }]}>Giao dịch yêu cầu xác thực bằng mã PIN 6 số. Kiểm tra chính xác cửa hàng trước khi xác nhận.</Text></View>
  </>
}

function CameraPermission({ model }: { model: QrModel }) {
  const denied = model.draft.previewVariant === 'denied'
  const Icon = denied ? CameraOff : Camera
  return <View style={local.permission}><View style={s.avatar}><Icon size={30} color={colors.primary} /></View><Text style={s.title}>{denied ? 'Quyền Camera đã bị từ chối' : 'Cấp quyền truy cập Camera'}</Text><Text style={local.description}>{denied ? 'Vui lòng mở Cài đặt ứng dụng để cấp lại quyền sử dụng máy ảnh.' : 'FinVault cần quyền truy cập Camera để quét mã QR thanh toán và đăng nhập nhanh chóng.'}</Text>{denied ? <Button label="Mở Cài đặt hệ thống" disabled /> : null}</View>
}

function WebLoginFrame({ model, navigation }: { model: QrModel; navigation: ScaffoldNavigation }) {
  const [inspect, setInspect] = useState(false)
  const state = model.draft.previewVariant ?? 'ready'
  const approved = state === 'approved'
  return <Screen scrollable={false} padded={false} avoidKeyboard={false} style={local.cameraScreen} statusBarStyle="light-content" contentContainerStyle={local.fill}>
    <View style={local.darkHeader}><Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={navigation.onBack} style={local.iconButton}><X size={20} color={colors.primaryForeground} /></Pressable><Text style={local.cameraTitle}>Quét mã QR</Text><Pressable onLongPress={() => setInspect(true)}><Text style={local.cameraCaption}>MÔ PHỎNG</Text></Pressable></View>
    <View style={local.webBackground}><QrCode size={140} color={colors.textMuted} opacity={0.15} /></View>
    <View style={local.webSheet}><View style={local.handle} /><View style={s.avatar}>{approved ? <CircleCheck size={30} color={colors.primary} /> : <Monitor size={28} color={colors.primary} />}</View><Text style={local.webTitle}>{approved ? 'Đã tiếp nhận xác nhận' : 'Đăng nhập FinVault Web?'}</Text><Text style={local.description}>Một trình duyệt trên máy tính đang yêu cầu đăng nhập bằng tài khoản {model.page.rows?.[0]?.value}.</Text><Text style={s.badge}>Yêu cầu mô phỏng</Text><View style={s.source}><ShieldCheck size={18} color={colors.primary} /><Text style={[s.caption, { flex: 1 }]}>Chỉ xác nhận nếu chính bạn đang mở trang đăng nhập trên máy tính.</Text></View><Button style={local.webAction} label={approved ? 'Hoàn tất' : 'Xác nhận đăng nhập'} disabled={state === 'expired' || state === 'sending'} onPress={() => approved ? navigation.onBack?.() : model.setField('previewVariant', 'approved')} /><Button style={local.webAction} label="Hủy" variant="secondary" onPress={navigation.onBack} /><Text style={s.caption}>FinVault · Đồ án mô phỏng ví điện tử</Text></View>
    <PreviewInspector visible={inspect} onClose={() => setInspect(false)} model={model} groups={[{ field: 'previewVariant', label: 'Xác nhận Web', options: model.ui.confirmations }]} />
  </Screen>
}

const local = StyleSheet.create({
  fill: { flex: 1, gap: 0 },
  cameraScreen: { backgroundColor: colors.camera },
  darkHeader: { minHeight: 60, paddingHorizontal: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  iconButton: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  cameraTitle: { ...typography.label, color: colors.primaryForeground, textAlign: 'center' },
  cameraCaption: { ...typography.caption, color: colors.primaryForeground, textAlign: 'center' },
  scanBody: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 14 },
  scanFrame: { width: 220, height: 220, borderWidth: 2, borderColor: colors.accent, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  scanLine: { height: 2, backgroundColor: colors.accent, width: '110%', position: 'absolute', top: '55%' },
  gallery: { alignSelf: 'center', flexDirection: 'row', gap: 9, alignItems: 'center', padding: 16 },
  darkFooter: { ...typography.caption, fontSize: 10, color: colors.primaryForeground, textAlign: 'center', padding: 16 },
  permission: { alignItems: 'center', gap: 20, paddingTop: 100, paddingHorizontal: 16 },
  description: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
  webBackground: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  webSheet: { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 12, alignItems: 'center' },
  webTitle: { ...typography.screenTitle, fontSize: 18, color: colors.text, textAlign: 'center' },
  webAction: { width: '100%' },
  merchantAmount: { ...typography.balance, fontSize: 34, color: colors.primary },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border },
})
