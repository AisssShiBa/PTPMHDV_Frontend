import { useState, type ReactNode } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ArrowLeft, Check, LockKeyhole, X, MonitorSmartphone } from 'lucide-react-native'
import { Button } from '../../components/Button'
import { Screen } from '../../components/Screen'
import { PreviewCard, PreviewLayout, PreviewRows } from '../../components/PreviewLayout'
import { PreviewScenario } from '../../components/PreviewScenario'
import { featureStyles as s } from '../../theme/featureStyles'
import { colors, radii, sizes, spacing, typography } from '../../theme/tokens'
import type { ScaffoldNavigation } from '../../lib/featureScaffold'
import { formatVnd } from '../../lib/money'
import { normalizePinAmount, useLivePin } from './useLivePin'
import { usePinPreview } from './usePinPreview'
import type { PinOrigin, PinView, TransactionPinProps } from './pin.types'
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

export function ManagePinScreen({ onDone }: { onDone: () => void }) {
  return <LivePinScreen mode="manage" onCancel={onDone} />
}

export function TransactionPinScreen(props: TransactionPinProps) {
  const { paymentId, amount: submittedAmount, origin } = props.request
  const amount = normalizePinAmount(submittedAmount)
  if (!paymentId || paymentId !== paymentId.trim() || amount === null) {
    return (
      <LivePinSheet onClose={props.onCancel}>
        <Text accessibilityRole="alert" style={s.body}>Thiếu mã giao dịch hoặc số tiền hợp lệ. Vui lòng quay lại kiểm tra giao dịch.</Text>
      </LivePinSheet>
    )
  }
  return <LivePinScreen key={JSON.stringify([origin, paymentId, amount])} mode="verify" amount={amount} {...props} />
}

function LivePinScreen(props: { mode: 'manage'; onCancel: () => void } | (TransactionPinProps & { mode: 'verify'; amount: string })) {
  const form = useLivePin(props)
  const verifying = props.mode === 'verify'
  const leave = () => {
    if (verifying && form.complete) return
    form.cancel()
    props.onCancel()
  }
  const canEnter = form.status && !form.status.isLocked && (!verifying || form.status.hasPin)
  const retryStatus = !form.loading && (!form.status || (form.status.isLocked && form.secondsLeft === 0) ||
    form.error?.code === 'PIN_ALREADY_EXISTS')
  const needsPin = verifying && form.status && !form.status.hasPin

  const messages = (
    <>
      {form.loading ? <Text accessibilityLiveRegion="polite" style={styles.description}>Đang kiểm tra trạng thái PIN…</Text> : null}
      {form.error && form.error.code !== 'PIN_LOCKED' ? <Text accessibilityRole="alert" style={styles.pinAlert}>{form.error.message}</Text> : null}
      {form.status?.isLocked ? (
        <Text accessibilityRole="alert" style={styles.pinAlert}>
          {form.secondsLeft > 0
            ? `Mã PIN đang bị khóa. Thử lại sau ${Math.floor(form.secondsLeft / 60)}:${String(form.secondsLeft % 60).padStart(2, '0')}.`
            : 'Kiểm tra lại trạng thái PIN trước khi thử tiếp.'}
        </Text>
      ) : null}
      {needsPin ? (
        <Text style={s.body}>Bạn cần tạo mã PIN giao dịch trong tab Tôi.</Text>
      ) : null}
      {retryStatus ? (
        <Button label="Kiểm tra lại trạng thái PIN" variant="secondary" onPress={form.retryStatus} />
      ) : null}
    </>
  )
  const keypad = !form.complete && canEnter && !form.loading ? (
    <PinPad
      key={form.padVersion + '-' + form.step}
      mode="live"
      layout={verifying ? 'sheet' : 'manage'}
      busy={form.busy}
      label={verifying ? 'Xác nhận PIN' : !form.finalStep ? 'Tiếp tục' : form.isChange ? 'Lưu mã PIN mới' : 'Tạo mã PIN'}
      onContinue={(pin) => void form.submit(pin)}
    />
  ) : null

  if (props.mode === 'verify') {
    return (
      <LivePinSheet onClose={leave} complete={form.complete}>
        <View style={styles.transactionSummary}>
          <View style={s.row}>
            <Text style={s.muted}>Loại giao dịch</Text>
            <Text style={styles.transactionType}>{pinOriginLabels[props.request.origin]}</Text>
          </View>
          {props.request.recipientLabel ? (
            <View style={s.row}><Text style={s.muted}>Người nhận</Text><Text style={s.strong}>{props.request.recipientLabel}</Text></View>
          ) : null}
          <View style={s.divider} />
          <View style={s.row}>
            <Text style={s.body}>Số tiền</Text>
            <Text style={styles.transactionAmount}>{formatVnd(props.amount)}</Text>
          </View>
        </View>
        {messages}
        {form.complete ? <Text accessibilityLiveRegion="polite" style={s.section}>Đã xác thực mã PIN.</Text> : keypad}
      </LivePinSheet>
    )
  }

  const firstChangeStep = form.isChange && form.step === 0 && !form.complete
  const title = form.complete
    ? form.isChange ? 'Đã đổi mã PIN' : 'Đã tạo mã PIN'
    : form.status ? form.stepLabel : 'Mã PIN giao dịch'
  return (
    <Screen header={<PinManageHeader onBack={leave} />} contentContainerStyle={styles.manageContent}>
      <View style={styles.intro}>
        <View style={s.avatar}>
          {form.complete ? <Check size={26} color={colors.primary} /> : <LockKeyhole size={26} color={colors.primary} />}
        </View>
        {form.status && !form.complete && !form.status.isLocked ? (
          <Text style={styles.stepBadge}>{form.isChange ? 'Đổi PIN' : 'Tạo PIN'} · Bước {form.step + 1}/{form.stepCount}</Text>
        ) : null}
        <Text accessibilityRole="header" style={[s.title, styles.centerText]}>{title}</Text>
        {firstChangeStep ? (
          <>
            <Text style={styles.description}>Tài khoản này đã có PIN giao dịch. Nhập PIN hiện tại để đổi sang mã mới.</Text>
            {!form.status?.isLocked && !form.busy && !retryStatus ? (
              <Pressable accessibilityRole="button" onPress={form.retryStatus} style={styles.statusAction}>
                <Text style={s.strong}>Kiểm tra lại trạng thái PIN</Text>
              </Pressable>
            ) : null}
          </>
        ) : form.status && !form.complete && !form.status.isLocked ? (
          <Text style={styles.description}>Dùng 6 chữ số để xác thực giao dịch. Giữ mã PIN cho riêng bạn.</Text>
        ) : null}
      </View>
      {messages}
      {form.complete ? <Button label="Xong" onPress={leave} /> : keypad}
    </Screen>
  )
}

const pinOriginLabels: Record<PinOrigin, string> = {
  payment: 'Chuyển tiền',
  cashout: 'Rút tiền mô phỏng',
  telco: 'Nạp điện thoại',
  bill: 'Thanh toán hóa đơn',
  qr: 'Thanh toán QR',
}

function PinManageHeader({ onBack }: { onBack: () => void }) {
  return (
    <View style={styles.manageHeader}>
      <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={onBack} style={styles.close}>
        <ArrowLeft size={22} color={colors.text} />
      </Pressable>
      <Text style={styles.stepBadge}>Bản mô phỏng đồ án học tập</Text>
      <View style={styles.headerSpacer} />
    </View>
  )
}

function LivePinSheet({ onClose, complete, children }: { onClose: () => void; complete?: boolean; children: ReactNode }) {
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          <ScrollView contentContainerStyle={styles.sheetContent}>
            <View style={styles.handle} />
            <View style={s.row}>
              <View style={s.grow}>
                <Text accessibilityRole="header" style={s.section}>Xác thực mã PIN</Text>
                <Text style={s.caption}>Bảo mật giao dịch FinVault</Text>
              </View>
              {!complete ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Hủy" onPress={onClose} style={styles.sheetClose}>
                  <X size={18} color={colors.text} />
                </Pressable>
              ) : null}
            </View>
            {children}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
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
  manageHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  headerSpacer: { width: sizes.minimumTouchTarget },
  manageContent: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingBottom: spacing.xxl },
  intro: { alignItems: 'center', gap: spacing.sm },
  stepBadge: { ...typography.label, color: colors.primary, backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: '#AFEBE6', borderRadius: radii.pill, overflow: 'hidden', paddingHorizontal: spacing.md, paddingVertical: spacing.xs, textAlign: 'center' },
  centerText: { textAlign: 'center' },
  statusAction: { minHeight: sizes.minimumTouchTarget, justifyContent: 'center' },
  pinAlert: { ...s.body, color: colors.error, backgroundColor: colors.errorBackground, padding: spacing.md, borderRadius: radii.control },
  transactionSummary: { ...s.softCard, backgroundColor: colors.background, borderWidth: 1, borderColor: '#D3EBFA' },
  transactionType: { ...s.strong, backgroundColor: colors.surface, borderRadius: radii.small, overflow: 'hidden', paddingHorizontal: spacing.sm },
  transactionAmount: { ...typography.screenTitle, color: colors.primary },
  sheetClose: { width: sizes.minimumTouchTarget, height: sizes.minimumTouchTarget, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background, borderRadius: radii.pill },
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
