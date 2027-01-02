import { useEffect, useState, type ReactNode } from 'react'
import { ActivityIndicator, Alert, AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import {
  AlertCircle,
  Camera,
  CameraOff,
  CircleCheck,
  Clock3,
  Flashlight,
  Image,
  Monitor,
  QrCode,
  ShieldCheck,
  Store,
  X
} from 'lucide-react-native'
import { api as sharedApi } from '../../lib/api'
import { confirmWebQrLogin } from '../auth'
import type { ScaffoldNavigation } from '../../lib/featureScaffold'
import { Button } from '../../components/Button'
import { Screen } from '../../components/Screen'
import { ScreenHeader } from '../../components/ScreenHeader'
import { PreviewCard, PreviewLayout, PreviewRows } from '../../components/PreviewLayout'
import { PreviewInspector } from '../../components/PreviewInspector'
import { PreviewScenario } from '../../components/PreviewScenario'
import { featureStyles as s } from '../../theme/featureStyles'
import { colors, radii, sizes, spacing, typography } from '../../theme/tokens'
import { MerchantQrPayScreen } from './MerchantQrPayScreen'
import { PaymentApprovalQrScreen } from './PaymentApprovalQrScreen'
import { useQrPreview, useQrScanner } from './useQrPreview'
import type { MerchantPaymentHandoff, QrApiPort, QrCameraScannerPort, QrView } from './types'

export type QrScreenProps = {
  view?: QrView
  api?: QrApiPort
  camera?: QrCameraScannerPort
  renderCameraView?: (props: { onBarcodeScanned: (rawData: string) => void }) => ReactNode
  onQrLoginIntent?: (payload: { qrId: string; nonce: string }) => void
  onP2pTransferIntent?: (payload: { recipient: string; fullName?: string }) => void
  onProceedToPayment?: (handoff: MerchantPaymentHandoff) => void
  onReturnToWallet?: () => void
  onPaymentSettled?: () => void
  onPaymentDone?: () => void
} & ScaffoldNavigation

const defaultQrApi: QrApiPort = {
  verifyMerchantQr: (token, signal) => sharedApi.merchants.verifyQr(token, signal),
  confirmQrLogin: confirmWebQrLogin,
  p2pQuote: (payload, signal) => sharedApi.payments.p2pQuote(payload, signal),
  p2pCheckout: (payload, idempotencyKey, signal) => sharedApi.payments.p2pCheckout(payload, idempotencyKey, signal),
  merchantCheckout: (payload, idempotencyKey, signal) => sharedApi.payments.merchantCheckout(payload, idempotencyKey, signal),
  verifyPin: (payload) => sharedApi.pin.verify(payload),
  confirmPayment: (paymentId, transactionToken, signal) => sharedApi.payments.confirm(paymentId, transactionToken, signal),
  getPaymentById: (id, signal) => sharedApi.payments.getById(id, signal)
}

export function QrScreen({
  view,
  api,
  camera,
  renderCameraView,
  onQrLoginIntent,
  onP2pTransferIntent,
  onProceedToPayment,
  onReturnToWallet,
  onPaymentSettled,
  onPaymentDone,
  ...navigation
}: QrScreenProps) {
  if (!view || api || camera || renderCameraView) {
    return (
      <LiveQrScreen
        api={api ?? defaultQrApi}
        camera={camera}
        onPaymentDone={onPaymentDone}
        onPaymentSettled={onPaymentSettled}
        onProceedToPayment={onProceedToPayment}
        onQrLoginIntent={onQrLoginIntent}
        onP2pTransferIntent={onP2pTransferIntent}
        onReturnToWallet={onReturnToWallet ?? navigation.onBack}
        renderCameraView={renderCameraView}
      />
    )
  }

  return <PreviewQrScreen view={view} {...navigation} />
}

function LiveQrScreen({
  api,
  camera,
  renderCameraView,
  onQrLoginIntent,
  onP2pTransferIntent,
  onProceedToPayment,
  onReturnToWallet,
  onPaymentSettled,
  onPaymentDone
}: {
  api: QrApiPort
  camera?: QrCameraScannerPort
  renderCameraView?: (props: { onBarcodeScanned: (rawData: string) => void }) => ReactNode
  onQrLoginIntent?: (payload: { qrId: string; nonce: string }) => void
  onP2pTransferIntent?: (payload: { recipient: string; fullName?: string }) => void
  onProceedToPayment?: (handoff: MerchantPaymentHandoff) => void
  onReturnToWallet?: () => void
  onPaymentSettled?: () => void
  onPaymentDone?: () => void
}) {
  const scanner = useQrScanner({
    api,
    camera,
    onQrLoginIntent
  })
  const blocked = scanner.phase.step === 'PERMISSION_REQUIRED' && scanner.phase.permission === 'blocked'
  const { checkPermission } = scanner

  useEffect(() => {
    if (!blocked) return
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void checkPermission()
    })
    return () => subscription.remove()
  }, [blocked, checkPermission])

  if (scanner.phase.step === 'PERMISSION_REQUIRED') {
    const unavailable = scanner.phase.permission === 'unavailable'
    const denied = blocked || scanner.phase.permission === 'denied'
    const Icon = denied || unavailable ? CameraOff : Camera
    return (
      <Screen
        header={
          <ScreenHeader
            title="Quyền truy cập camera"
            onBack={onReturnToWallet}
            badge={false}
          />
        }
        footer={
          <View style={liveStyles.footer}>
            {!unavailable ? (
              <Button
                label={blocked ? 'Mở Cài đặt' : denied ? 'Cấp lại quyền Camera' : 'Cho phép truy cập máy ảnh'}
                onPress={() => {
                  if (blocked) {
                    void Linking.openSettings().catch(() => {
                      Alert.alert('Không mở được Cài đặt', 'Hãy mở Cài đặt trên điện thoại và bật quyền Máy ảnh cho ứng dụng.')
                    })
                  } else {
                    void scanner.requestPermission()
                  }
                }}
              />
            ) : null}
            {onReturnToWallet ? (
              <Button
                label={denied ? 'Đóng' : 'Để sau'}
                variant="secondary"
                onPress={onReturnToWallet}
              />
            ) : null}
          </View>
        }
      >
        <View style={local.permission}>
          <View style={liveStyles.iconCircle}>
            <Icon size={32} color={denied || unavailable ? colors.error : colors.primary} />
          </View>
          <Text style={s.title}>
            {unavailable
              ? 'Camera chưa sẵn sàng'
              : denied
                ? 'Quyền Camera đã bị từ chối'
                : 'Cấp quyền truy cập Camera'}
          </Text>
          <Text style={local.description}>
            {unavailable
              ? 'Camera chưa sẵn sàng trên thiết bị hoặc đang chờ cấu hình quyền camera (D07).'
              : blocked
                ? 'Mở Cài đặt, bật quyền Máy ảnh rồi quay lại để quét mã QR.'
                : denied
                  ? 'Bạn đã từ chối quyền Camera. Bạn có thể cấp lại quyền để quét mã QR.'
                  : 'FinVault cần quyền truy cập Camera để quét mã QR thanh toán và đăng nhập nhanh chóng.'}
          </Text>
        </View>
      </Screen>
    )
  }

  if (scanner.phase.step === 'VERIFYING') {
    return (
      <Screen
        scrollable={false}
        padded={false}
        avoidKeyboard={false}
        statusBarStyle="light-content"
        style={local.cameraScreen}
        contentContainerStyle={local.fill}
      >
        <View style={local.darkHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng quét QR"
            onPress={onReturnToWallet}
            style={local.iconButton}
          >
            <X size={22} color={colors.primaryForeground} />
          </Pressable>
          <Text style={local.cameraTitle}>FinVault Lens • Quét mã</Text>
          <View style={local.iconButton} />
        </View>
        <View style={local.scanBody}>
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={local.cameraTitle}>Đang xử lý mã QR...</Text>
          <Text style={local.cameraCaption}>
            Đang xác minh mã QR với máy chủ • Chống nhận đúp
          </Text>
        </View>
      </Screen>
    )
  }

  if (scanner.phase.step === 'QR_LOGIN_CONFIRM' || scanner.phase.step === 'QR_LOGIN_DONE') {
    const done = scanner.phase.step === 'QR_LOGIN_DONE'
    return (
      <Screen
        scrollable={false}
        padded={false}
        avoidKeyboard={false}
        style={local.cameraScreen}
        statusBarStyle="light-content"
        contentContainerStyle={local.fill}
      >
        <View style={local.darkHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
            onPress={done ? onReturnToWallet : scanner.cancelQrLogin}
            style={local.iconButton}
          >
            <X size={20} color={colors.primaryForeground} />
          </Pressable>
          <Text style={local.cameraTitle}>Quét mã QR</Text>
          <View style={local.iconButton} />
        </View>
        <View style={local.webBackground}>
          <QrCode size={140} color={colors.textMuted} opacity={0.15} />
        </View>
        <View style={local.webSheet}>
          <View style={local.handle} />
          <View style={[s.avatar, done && liveStyles.successCircle]}>
            {done ? (
              <CircleCheck size={30} color={colors.success} />
            ) : (
              <Monitor size={28} color={colors.primary} />
            )}
          </View>
          <Text style={local.webTitle}>
            {done ? 'Đã đăng nhập trên máy tính' : 'Đăng nhập FinVault Web?'}
          </Text>
          <Text style={local.description}>
            {scanner.phase.step === 'QR_LOGIN_DONE'
              ? scanner.phase.message
              : 'Một trình duyệt trên máy tính đang yêu cầu đăng nhập bằng tài khoản FinVault của bạn.'}
          </Text>
          {!done ? (
            <View style={s.source}>
              <ShieldCheck size={18} color={colors.primary} />
              <Text style={[s.caption, { flex: 1 }]}>
                Chỉ xác nhận nếu chính bạn đang mở trang đăng nhập trên máy tính.
              </Text>
            </View>
          ) : null}

          {done ? (
            <>
              {onReturnToWallet ? (
                <Button
                  style={local.webAction}
                  label="Hoàn tất & Về trang chủ"
                  onPress={onReturnToWallet}
                />
              ) : null}
              <Button
                style={local.webAction}
                label="Quét mã khác"
                variant={onReturnToWallet ? 'secondary' : 'primary'}
                onPress={scanner.resetScanner}
              />
            </>
          ) : (
            <>
              <Button
                style={local.webAction}
                label="Xác nhận đăng nhập"
                loading={scanner.loginBusy}
                loadingLabel="Đang xác thực phiên..."
                onPress={() => void scanner.confirmQrLogin()}
              />
              <Button
                style={local.webAction}
                label="Hủy"
                variant="secondary"
                disabled={scanner.loginBusy}
                onPress={scanner.cancelQrLogin}
              />
            </>
          )}
          <Text style={s.caption}>
            FinVault là đồ án học tập mô phỏng ví điện tử, không phải dịch vụ tài chính thật.
          </Text>
        </View>
      </Screen>
    )
  }

  if (scanner.phase.step === 'MERCHANT_READY') {
    return (
      <MerchantQrPayScreen
        key={`${scanner.phase.verified.merchantId}:${scanner.phase.verified.outletId}`}
        api={api}
        onCancel={scanner.resetScanner}
        onPaymentSettled={onPaymentSettled}
        onProceedToPayment={onProceedToPayment}
        onReturnToWallet={() => {
          scanner.resetScanner()
          if (onReturnToWallet) onReturnToWallet()
          else onPaymentDone?.()
        }}
        verified={scanner.phase.verified}
        qrToken={scanner.phase.qrToken}
      />
    )
  }

  if (scanner.phase.step === 'PAYMENT_READY') {
    return (
      <PaymentApprovalQrScreen
        key={scanner.phase.payment.id}
        api={api}
        payment={scanner.phase.payment}
        title={scanner.phase.title}
        onCancel={scanner.resetScanner}
        onPaymentSettled={onPaymentSettled}
        onReturnToWallet={() => {
          scanner.resetScanner()
          if (onReturnToWallet) onReturnToWallet()
          else onPaymentDone?.()
        }}
      />
    )
  }

  if (scanner.phase.step === 'TRAVEL_TICKET_READY') {
    const ticket = scanner.phase
    return (
      <Screen
        scrollable={false}
        padded={false}
        avoidKeyboard={false}
        style={local.cameraScreen}
        statusBarStyle="light-content"
        contentContainerStyle={local.fill}
      >
        <View style={local.darkHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
            onPress={scanner.resetScanner}
            style={local.iconButton}
          >
            <X size={20} color={colors.primaryForeground} />
          </Pressable>
          <Text style={local.cameraTitle}>Kiểm tra vé điện tử</Text>
          <View style={local.iconButton} />
        </View>
        <View style={local.webBackground}>
          <QrCode size={140} color={colors.textMuted} opacity={0.15} />
        </View>
        <View style={local.webSheet}>
          <View style={local.handle} />
          <View style={[s.avatar, liveStyles.successCircle]}>
            <CircleCheck size={30} color={colors.success} />
          </View>
          <Text style={local.webTitle}>Vé điện tử hợp lệ</Text>
          <Text style={local.description}>
            Mã đặt chỗ: {ticket.bookingCode}
            {ticket.operator ? `\n${ticket.operator}` : ''}
            {ticket.route ? `\n${ticket.route}` : ''}
            {ticket.departDate ? ` · ${ticket.departDate}` : ''}
          </Text>
          <Button
            style={local.webAction}
            label="Quét mã khác"
            onPress={scanner.resetScanner}
          />
          {onReturnToWallet ? (
            <Button
              style={local.webAction}
              label="Về Ví"
              variant="secondary"
              onPress={onReturnToWallet}
            />
          ) : null}
        </View>
      </Screen>
    )
  }

  if (scanner.phase.step === 'P2P_READY') {
    const p2p = scanner.phase
    return (
      <Screen
        scrollable={false}
        padded={false}
        avoidKeyboard={false}
        style={local.cameraScreen}
        statusBarStyle="light-content"
        contentContainerStyle={local.fill}
      >
        <View style={local.darkHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
            onPress={scanner.resetScanner}
            style={local.iconButton}
          >
            <X size={20} color={colors.primaryForeground} />
          </Pressable>
          <Text style={local.cameraTitle}>Chuyển tiền qua QR</Text>
          <View style={local.iconButton} />
        </View>
        <View style={local.webBackground}>
          <QrCode size={140} color={colors.textMuted} opacity={0.15} />
        </View>
        <View style={local.webSheet}>
          <View style={local.handle} />
          <Text style={local.webTitle}>
            {p2p.fullName ? `Chuyển tiền tới ${p2p.fullName}` : 'Chuyển tiền ví FinVault'}
          </Text>
          <Text style={local.description}>
            Người nhận: {p2p.recipient}
          </Text>
          <Button
            style={local.webAction}
            label="Mở màn Chuyển tiền"
            onPress={() => {
              scanner.resetScanner()
              if (onP2pTransferIntent) {
                onP2pTransferIntent({ recipient: p2p.recipient, fullName: p2p.fullName })
              } else {
                onReturnToWallet?.()
              }
            }}
          />
          <Button
            style={local.webAction}
            label="Quét lại"
            variant="secondary"
            onPress={scanner.resetScanner}
          />
        </View>
      </Screen>
    )
  }

  if (scanner.phase.step === 'ERROR') {
    return (
      <Screen
        scrollable={false}
        padded={false}
        avoidKeyboard={false}
        style={local.cameraScreen}
        statusBarStyle="light-content"
        contentContainerStyle={local.fill}
      >
        <View style={local.darkHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng"
            onPress={onReturnToWallet ?? scanner.resetScanner}
            style={local.iconButton}
          >
            <X size={20} color={colors.primaryForeground} />
          </Pressable>
          <Text style={local.cameraTitle}>FinVault Lens • Quét mã</Text>
          <View style={local.iconButton} />
        </View>
        <View style={local.webBackground}>
          <QrCode size={140} color={colors.textMuted} opacity={0.15} />
        </View>
        <View style={local.webSheet}>
          <View style={local.handle} />
          <View style={[s.avatar, liveStyles.errorCircle]}>
            <AlertCircle size={30} color={colors.error} />
          </View>
          <Text style={local.webTitle}>Quét không thành công</Text>
          <Text style={local.description}>{scanner.phase.message}</Text>
          <Button
            style={local.webAction}
            label="Quét lại"
            onPress={scanner.resetScanner}
          />
          {onReturnToWallet ? (
            <Button
              style={local.webAction}
              label="Đóng"
              variant="secondary"
              onPress={onReturnToWallet}
            />
          ) : null}
        </View>
      </Screen>
    )
  }

  return (
    <Screen
      scrollable={false}
      padded={false}
      avoidKeyboard={false}
      statusBarStyle="light-content"
      style={local.cameraScreen}
      edges={['top', 'left', 'right', 'bottom']}
      contentContainerStyle={local.fill}
    >
      <View style={local.darkHeader}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Đóng quét QR"
          onPress={onReturnToWallet}
          style={local.iconButton}
        >
          <X size={22} color={colors.primaryForeground} />
        </Pressable>
        <Text style={local.cameraTitle}>FinVault Lens • Quét mã</Text>
        <View style={local.iconButton}>
          <Flashlight size={20} color={colors.primaryForeground} />
        </View>
      </View>

      <View style={local.scanBody}>
        {renderCameraView ? (
          <View style={liveStyles.cameraViewport}>
            {renderCameraView({
              onBarcodeScanned: (rawData) => {
                void scanner.handleRawScan(rawData)
              }
            })}
            <View pointerEvents="none" style={liveStyles.scanOverlay}>
              <View style={local.scanFrame}>
                <View style={local.scanLine} />
              </View>
            </View>
          </View>
        ) : (
          <View style={local.scanFrame}>
            <QrCode size={110} color={colors.textMuted} opacity={0.25} strokeWidth={1} />
            <View style={local.scanLine} />
          </View>
        )}
        <Text style={local.cameraTitle}>Đưa mã QR vào khung để quét</Text>
        <Text style={local.cameraCaption}>
          Hỗ trợ QR thanh toán đơn Web, cửa hàng hoặc đăng nhập Web
        </Text>
        {!renderCameraView ? (
          <Text style={local.cameraCaption}>
            Đang chờ thành phần camera (D07) kết nối.
          </Text>
        ) : null}
      </View>

      <Text style={local.darkFooter}>
        FinVault • Đồ án mô phỏng ví điện tử, không phải dịch vụ tài chính thật
      </Text>
    </Screen>
  )
}

type QrModel = ReturnType<typeof useQrPreview>

function PreviewQrScreen({ view, ...navigation }: { view: QrView } & ScaffoldNavigation) {
  const model = useQrPreview(view)
  if (view === 'scan') return <ScanFrame model={model} navigation={navigation} />
  if (view === 'login-confirm') return <WebLoginFrame model={model} navigation={navigation} />
  return (
    <PreviewLayout
      model={model}
      navigation={navigation}
      title={view === 'permission' ? 'Quyền truy cập camera' : 'Xác nhận thanh toán'}
      operation
      actionLabel={view === 'permission' ? 'Cho phép truy cập máy ảnh' : 'Xác nhận và nhập PIN'}
      scenarios={[{ field: 'previewVariant', label: 'QR', options: view === 'permission' ? model.ui.permissions : model.ui.confirmations }]}
    >
      {view === 'permission' ? <CameraPermission model={model} /> : <MerchantFrame model={model} />}
    </PreviewLayout>
  )
}

function ScanFrame({ model, navigation }: { model: QrModel; navigation: ScaffoldNavigation }) {
  const [inspect, setInspect] = useState(false)
  return (
    <Screen scrollable={false} padded={false} avoidKeyboard={false} statusBarStyle="light-content" style={local.cameraScreen} edges={['top', 'left', 'right', 'bottom']} contentContainerStyle={local.fill}>
      <View style={local.darkHeader}>
        <Pressable accessibilityRole="button" accessibilityLabel="Đóng quét QR" onPress={navigation.onBack} style={local.iconButton}>
          <X size={22} color={colors.primaryForeground} />
        </Pressable>
        <Pressable onLongPress={() => setInspect(true)}>
          <Text style={local.cameraTitle}>FinVault Lens · Quét mã</Text>
        </Pressable>
        <View style={local.iconButton}><Flashlight size={20} color={colors.primaryForeground} /></View>
      </View>
      <View style={local.scanBody}>
        <View style={local.scanFrame}>
          <QrCode size={110} color={colors.textMuted} opacity={0.25} strokeWidth={1} />
          <View style={local.scanLine} />
        </View>
        <Text style={local.cameraTitle}>Đưa mã QR vào khung để quét</Text>
        <Text style={local.cameraCaption}>Hỗ trợ QR thanh toán hoặc đăng nhập FinVault Web</Text>
        <Text style={local.cameraCaption}>Mô phỏng · Camera chưa mở</Text>
        <PreviewScenario model={model} variants={model.ui.states} />
      </View>
      <View style={local.gallery}>
        <Image size={18} color={colors.primaryForeground} />
        <Text style={local.cameraCaption}>Chọn ảnh QR từ thư viện</Text>
      </View>
      <Text style={local.darkFooter}>FinVault · Đồ án mô phỏng ví điện tử</Text>
      <PreviewInspector visible={inspect} onClose={() => setInspect(false)} model={model} groups={[{ field: 'previewVariant', label: 'Quét QR', options: model.ui.states }]} actions={navigation.actions} />
    </Screen>
  )
}

function MerchantFrame({ model }: { model: QrModel }) {
  const data = model.ui.merchant
  return (
    <>
      <View style={s.row}>
        <View style={s.source}><Clock3 size={15} color={colors.primary} /><Text style={s.caption}>Phiên mẫu · 04:32</Text></View>
        <Text style={s.caption}>QR mẫu · 01:45</Text>
      </View>
      <PreviewScenario model={model} variants={model.ui.confirmations} />
      <PreviewCard>
        <View style={s.source}><QrCode size={18} color={colors.primary} /><Text style={s.strong}>Thanh toán quét mã QR tại bàn</Text></View>
        <Text style={s.caption}>Đơn vị thụ hưởng</Text>
        <View style={s.row}>
          <Store size={26} color={colors.primary} />
          <View style={s.grow}>
            <Text style={s.section}>{model.page.rows?.[0]?.value}</Text>
            <Text style={s.caption}>Mã đơn vị: {data.code}</Text>
          </View>
          <CircleCheck size={18} color={colors.primary} />
        </View>
        <View style={[s.softCard, { alignItems: 'center' }]}>
          <Text style={s.caption}>Tổng tiền cần thanh toán</Text>
          <Text style={local.merchantAmount}>{data.amount}</Text>
          <Text style={s.caption}>Phí giao dịch: {data.fee}</Text>
        </View>
        <Text style={s.caption}>Nội dung / Ghi chú</Text>
        <Text style={s.body}>{data.note}</Text>
        <PreviewRows rows={[{ label: 'Nguồn tiền trích nợ', value: 'Ví cá nhân FinVault' }, { label: 'Số dư khả dụng', value: data.available }, { label: 'Số dư dự kiến sau trừ', value: data.balanceAfter }]} />
      </PreviewCard>
      <View style={s.source}>
        <ShieldCheck size={22} color={colors.primary} />
        <Text style={[s.caption, { flex: 1 }]}>Giao dịch yêu cầu xác thực bằng mã PIN 6 số. Kiểm tra chính xác cửa hàng trước khi xác nhận.</Text>
      </View>
    </>
  )
}

function CameraPermission({ model }: { model: QrModel }) {
  const denied = model.draft.previewVariant === 'denied'
  const Icon = denied ? CameraOff : Camera
  return (
    <View style={local.permission}>
      <View style={s.avatar}><Icon size={30} color={colors.primary} /></View>
      <Text style={s.title}>{denied ? 'Quyền Camera đã bị từ chối' : 'Cấp quyền truy cập Camera'}</Text>
      <Text style={local.description}>
        {denied
          ? 'Vui lòng mở Cài đặt ứng dụng để cấp lại quyền sử dụng máy ảnh.'
          : 'FinVault cần quyền truy cập Camera để quét mã QR thanh toán và đăng nhập nhanh chóng.'}
      </Text>
      {denied ? <Button label="Mở Cài đặt hệ thống" disabled /> : null}
    </View>
  )
}

function WebLoginFrame({ model, navigation }: { model: QrModel; navigation: ScaffoldNavigation }) {
  const [inspect, setInspect] = useState(false)
  const state = model.draft.previewVariant ?? 'ready'
  const approved = state === 'approved'
  return (
    <Screen scrollable={false} padded={false} avoidKeyboard={false} style={local.cameraScreen} statusBarStyle="light-content" contentContainerStyle={local.fill}>
      <View style={local.darkHeader}>
        <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={navigation.onBack} style={local.iconButton}>
          <X size={20} color={colors.primaryForeground} />
        </Pressable>
        <Text style={local.cameraTitle}>Quét mã QR</Text>
        <Pressable onLongPress={() => setInspect(true)}><Text style={local.cameraCaption}>MÔ PHỎNG</Text></Pressable>
      </View>
      <View style={local.webBackground}><QrCode size={140} color={colors.textMuted} opacity={0.15} /></View>
      <View style={local.webSheet}>
        <View style={local.handle} />
        <View style={s.avatar}>{approved ? <CircleCheck size={30} color={colors.primary} /> : <Monitor size={28} color={colors.primary} />}</View>
        <Text style={local.webTitle}>{approved ? 'Đã tiếp nhận xác nhận' : 'Đăng nhập FinVault Web?'}</Text>
        <Text style={local.description}>Một trình duyệt trên máy tính đang yêu cầu đăng nhập bằng tài khoản {model.page.rows?.[0]?.value}.</Text>
        <Text style={s.badge}>Yêu cầu mô phỏng</Text>
        <View style={s.source}>
          <ShieldCheck size={18} color={colors.primary} />
          <Text style={[s.caption, { flex: 1 }]}>Chỉ xác nhận nếu chính bạn đang mở trang đăng nhập trên máy tính.</Text>
        </View>
        <Button style={local.webAction} label={approved ? 'Hoàn tất' : 'Xác nhận đăng nhập'} disabled={state === 'expired' || state === 'sending'} onPress={() => (approved ? navigation.onBack?.() : model.setField('previewVariant', 'approved'))} />
        <Button style={local.webAction} label="Hủy" variant="secondary" onPress={navigation.onBack} />
        <Text style={s.caption}>FinVault · Đồ án mô phỏng ví điện tử</Text>
      </View>
      <PreviewInspector visible={inspect} onClose={() => setInspect(false)} model={model} groups={[{ field: 'previewVariant', label: 'Xác nhận Web', options: model.ui.confirmations }]} />
    </Screen>
  )
}

const liveStyles = StyleSheet.create({
  footer: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: sizes.pagePadding,
    paddingVertical: spacing.md,
    gap: spacing.sm
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: radii.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center'
  },
  successCircle: {
    backgroundColor: colors.successBackground
  },
  errorCircle: {
    backgroundColor: colors.errorBackground
  },
  cameraViewport: {
    width: '100%',
    height: 300,
    borderRadius: radii.card,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center'
  },
  scanOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'center',
    alignItems: 'center'
  }
})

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
  merchantAmount: { ...typography.balance, fontSize: 28, color: colors.primary },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border },
})
