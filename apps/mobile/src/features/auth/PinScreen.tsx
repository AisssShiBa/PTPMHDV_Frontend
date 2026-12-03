import { useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { LockKeyhole, X, MonitorSmartphone } from 'lucide-react-native'
import { Button } from '../../components/Button'
import { PreviewCard, PreviewLayout, PreviewRows } from '../../components/PreviewLayout'
import { PreviewScenario } from '../../components/PreviewScenario'
import { featureStyles as s } from '../../theme/featureStyles'
import { colors, radii, sizes, spacing } from '../../theme/tokens'
import type { ScaffoldNavigation } from '../../lib/featureScaffold'
import { usePinPreview } from './usePinPreview'
import type { PinOrigin, PinView } from './pin.types'
import { PinPad } from './PinPad'

export function PinScreen({ view, origin, ...navigation }: { view: PinView; origin?: PinOrigin } & ScaffoldNavigation) {
  const model = usePinPreview(view, origin)
  const [sheetOpen, setSheetOpen] = useState(true)
  return (
    <PreviewLayout model={model} navigation={{ ...navigation, onNext: undefined }} title={view === 'devices' ? 'Thiết bị đã đăng nhập' : view === 'verify' ? 'Xác nhận giao dịch' : ''} scenarios={[{ field: 'pinState', label: 'Trạng thái PIN', options: model.ui.states }]}>
      {view === 'devices' ? <DevicesFrame /> : <>
        <PreviewScenario model={model} variants={model.ui.states} field="pinState" />
        {view === 'verify' ? <>
          <PreviewCard title="Giao dịch cần xác thực"><PreviewRows rows={model.page.rows} /></PreviewCard>
          <Button label="Nhập mã PIN" onPress={() => setSheetOpen(true)} />
          <PinSheet model={model} visible={sheetOpen && model.status === 'success'} onClose={() => setSheetOpen(false)} onNext={() => { setSheetOpen(false); navigation.onNext?.() }} />
        </> : <PinSetup model={model} change={view === 'change'} />}
      </>}
    </PreviewLayout>
  )
}

type PinModel = ReturnType<typeof usePinPreview>

function DevicesFrame() {
  return <>
    <PreviewCard soft title="Quản lý phiên thiết bị"><Text style={s.body}>Giao diện đang chờ nguồn dữ liệu phiên đăng nhập.</Text></PreviewCard>
    <PreviewCard title="Thiết bị hiện tại"><View style={s.upload}><MonitorSmartphone size={36} color={colors.textMuted} /><Text style={s.section}>Chưa kết nối dữ liệu thiết bị</Text><Text style={s.caption}>Quản lý thiết bị chưa được hỗ trợ.</Text></View></PreviewCard>
    <PreviewCard title="Các phiên khác"><Text style={s.muted}>Chưa có danh sách phiên được hỗ trợ.</Text><Button label="Đăng xuất các phiên khác" disabled /></PreviewCard>
  </>
}

function PinSetup({ model, change }: { model: PinModel; change: boolean }) {
  const steps = change ? model.ui.changeSteps : model.ui.setupSteps
  const step = Math.min(Number.parseInt(model.draft.pinStep ?? '0', 10) || 0, steps.length - 1)
  const blocked = ['sending', 'locked', 'expired', 'success'].includes(model.draft.pinState ?? '')
  return <View style={styles.setup}>
    <View style={s.center}><View style={s.avatar}><LockKeyhole size={24} color={colors.primary} strokeWidth={1.8} /></View><Text style={s.badge}>{change ? 'Đổi PIN' : 'Tạo PIN'} · Bước {step + 1}/{steps.length}</Text><Text style={s.title}>{steps[step]}</Text><Text style={styles.description}>PIN gồm 6 số dùng để xác thực giao dịch chuyển tiền. Không chia sẻ PIN cho bất kỳ ai.</Text></View>
    <PinPad key={step} digits={model.ui.digits} disabled={blocked} label={step === steps.length - 1 ? 'Hoàn tất' : 'Tiếp tục'} onContinue={() => {
      if (step < steps.length - 1) model.setField('pinStep', String(step + 1))
      else model.setField('pinState', 'success')
    }} />
    {model.draft.pinState === 'success' ? <Button label="Quay lại" variant="secondary" onPress={() => { model.setField('pinStep', '0'); model.setField('pinState', 'input') }} /> : null}
  </View>
}

function PinSheet({ model, visible, onClose, onNext }: { model: PinModel; visible: boolean; onClose: () => void; onNext: () => void }) {
  const blocked = ['sending', 'locked', 'expired'].includes(model.draft.pinState ?? '')
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          <ScrollView contentContainerStyle={styles.sheetContent}>
            <View style={styles.handle} />
            <View style={s.row}>
              <View style={s.grow}>
                <Text accessibilityRole="header" style={s.section}>Xác thực mã PIN</Text>
                <Text style={s.caption}>Bảo mật giao dịch FinVault · Mô phỏng</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Đóng bảng PIN" onPress={onClose} style={styles.close}>
                <X size={18} color={colors.textMuted} />
              </Pressable>
            </View>
            <View style={styles.summaryBox}>
              <PreviewRows rows={model.page.rows} />
            </View>
            <PreviewScenario model={model} variants={model.ui.states} field="pinState" />
            <PinPad digits={model.ui.digits} disabled={blocked} label="Xác nhận PIN" onContinue={onNext} />
            <Text style={styles.sheetFooter}>
              FinVault là đồ án học tập mô phỏng ví điện tử, không phải dịch vụ tài chính thật.
            </Text>
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  setup: { gap: 32, paddingTop: 24 },
  description: { ...s.muted, textAlign: 'center', maxWidth: 300 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  sheet: { maxHeight: '92%', width: '100%', maxWidth: 720, alignSelf: 'center', backgroundColor: colors.surface, borderTopLeftRadius: radii.sheet, borderTopRightRadius: radii.sheet },
  sheetContent: { padding: spacing.lg, gap: spacing.lg },
  handle: { width: 40, height: 4, borderRadius: radii.pill, backgroundColor: colors.border, alignSelf: 'center' },
  close: { minHeight: sizes.minimumTouchTarget, minWidth: sizes.minimumTouchTarget, borderRadius: radii.pill, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' },
  summaryBox: { backgroundColor: colors.background, borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, padding: spacing.md },
  sheetFooter: { ...s.caption, textAlign: 'center', paddingTop: spacing.xs },
})
