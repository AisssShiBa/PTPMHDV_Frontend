import type { ReactNode } from 'react'
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { MerchantQrPayScreen } from './MerchantQrPayScreen'
import { useQrPreview } from './useQrPreview'
import type { MerchantPaymentHandoff, QrApiPort, QrCameraScannerPort } from './types'

export interface QrScreenProps {
  api: QrApiPort
  camera?: QrCameraScannerPort
  renderCameraView?: (props: { onBarcodeScanned: (rawData: string) => void }) => ReactNode
  onQrLoginIntent?: (payload: { qrId: string; nonce: string }) => void
  onProceedToPayment?: (handoff: MerchantPaymentHandoff) => void
  onReturnToWallet?: () => void
  onPaymentDone?: () => void
}

export function QrScreen({
  api,
  camera,
  renderCameraView,
  onQrLoginIntent,
  onProceedToPayment,
  onReturnToWallet,
  onPaymentDone
}: QrScreenProps) {
  const scanner = useQrPreview({
    api,
    camera,
    onQrLoginIntent
  })

  if (scanner.phase.step === 'PERMISSION_REQUIRED') {
    const unavailable = scanner.phase.permission === 'unavailable'
    const denied = scanner.phase.permission === 'denied'
    return (
      <View style={styles.card}>
        <Text style={styles.title}>Quét mã QR</Text>
        <Text style={styles.body}>
          {unavailable
            ? 'Camera chưa sẵn sàng trên thiết bị hoặc đang chờ cấu hình quyền camera (D07).'
            : denied
              ? 'Quyền camera đã bị từ chối. Vui lòng cấp quyền để tiếp tục quét mã QR.'
              : 'FinVault cần quyền sử dụng camera để quét mã QR thanh toán hoặc đăng nhập Web.'}
        </Text>
        {!unavailable ? (
          <TouchableOpacity onPress={() => void scanner.requestPermission()} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>Cấp quyền Camera</Text>
          </TouchableOpacity>
        ) : null}
        {onReturnToWallet ? (
          <TouchableOpacity onPress={onReturnToWallet} style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>Quay lại ví</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    )
  }

  if (scanner.phase.step === 'VERIFYING') {
    return (
      <View style={styles.card}>
        <ActivityIndicator size="large" />
        <Text style={styles.body}>Đang xác minh mã QR với máy chủ...</Text>
      </View>
    )
  }

  if (scanner.phase.step === 'QR_LOGIN_CONFIRM') {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>Xác nhận đăng nhập Web</Text>
        <Text style={styles.body}>
          Bạn vừa quét mã QR đăng nhập FinVault Web. Xác nhận đăng nhập bằng tài khoản hiện tại?
        </Text>
        <TouchableOpacity
          disabled={scanner.loginBusy}
          onPress={() => void scanner.confirmQrLogin()}
          style={[styles.primaryBtn, scanner.loginBusy && styles.disabled]}
        >
          <Text style={styles.primaryBtnText}>
            {scanner.loginBusy ? 'Đang xác nhận...' : 'Xác nhận đăng nhập'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity disabled={scanner.loginBusy} onPress={scanner.cancelQrLogin} style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>Hủy và quét lại</Text>
        </TouchableOpacity>
      </View>
    )
  }

  if (scanner.phase.step === 'QR_LOGIN_DONE') {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>Đăng nhập thành công</Text>
        <Text style={styles.body}>{scanner.phase.message}</Text>
        <TouchableOpacity onPress={scanner.resetScanner} style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>Quét mã khác</Text>
        </TouchableOpacity>
        {onReturnToWallet ? (
          <TouchableOpacity onPress={onReturnToWallet} style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>Quay lại ví</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    )
  }

  if (scanner.phase.step === 'MERCHANT_READY') {
    return (
      <MerchantQrPayScreen
        key={`${scanner.phase.verified.merchantId}:${scanner.phase.verified.outletId}`}
        api={api}
        onCancel={scanner.resetScanner}
        onProceedToPayment={onProceedToPayment}
        onReturnToWallet={() => {
          scanner.resetScanner()
          if (onReturnToWallet) onReturnToWallet()
          else onPaymentDone?.()
        }}
        verified={scanner.phase.verified}
      />
    )
  }

  if (scanner.phase.step === 'ERROR') {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>Không thể xử lý mã QR</Text>
        <Text style={styles.error}>{scanner.phase.message}</Text>
        <TouchableOpacity onPress={scanner.resetScanner} style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>Quét lại</Text>
        </TouchableOpacity>
        {onReturnToWallet ? (
          <TouchableOpacity onPress={onReturnToWallet} style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>Quay lại ví</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    )
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Đưa mã QR vào khung hình</Text>
      {renderCameraView ? (
        renderCameraView({
          onBarcodeScanned: (rawData) => {
            void scanner.handleRawScan(rawData)
          }
        })
      ) : (
        <Text style={styles.body}>Đang chờ thành phần camera (D07) kết nối.</Text>
      )}
      {onReturnToWallet ? (
        <TouchableOpacity onPress={onReturnToWallet} style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>Quay lại ví</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    gap: 12,
    padding: 16
  },
  title: {
    color: '#0f172a',
    fontSize: 18,
    fontWeight: '700'
  },
  body: {
    color: '#334155',
    fontSize: 14
  },
  error: {
    color: '#b42318',
    fontSize: 14
  },
  primaryBtn: {
    alignItems: 'center',
    backgroundColor: '#1456c0',
    borderRadius: 8,
    paddingVertical: 12
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600'
  },
  secondaryBtn: {
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderColor: '#cbd5e1',
    borderRadius: 8,
    borderWidth: 1,
    paddingVertical: 10
  },
  secondaryBtnText: {
    color: '#1e293b',
    fontSize: 14,
    fontWeight: '600'
  },
  disabled: {
    opacity: 0.55
  }
})
