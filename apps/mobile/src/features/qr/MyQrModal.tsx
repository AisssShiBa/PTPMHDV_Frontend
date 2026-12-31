import { Modal, StyleSheet, Text, View } from 'react-native'
import { Button } from '../../components/Button'
import { QrCodeSvg } from '../../components/QrCodeSvg'
import { Screen } from '../../components/Screen'
import { ScreenHeader } from '../../components/ScreenHeader'
import { colors, radii, spacing, typography } from '../../theme/tokens'

type MyQrModalProps = {
  visible: boolean
  onClose: () => void
  fullName?: string
  recipient?: string
}

export function MyQrModal({ visible, onClose, fullName, recipient }: MyQrModalProps) {
  const cleanRecipient = (recipient ?? '').trim()
  const cleanName = (fullName ?? '').trim()
  const payload = JSON.stringify({
    kind: 'P2P_TRANSFER',
    recipient: cleanRecipient,
    ...(cleanName ? { fullName: cleanName } : {}),
  })

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <Screen
        header={
          <ScreenHeader
            title="Mã QR của tôi"
            onBack={onClose}
            badge={false}
          />
        }
      >
        <View style={styles.container}>
          <Text style={styles.subtitle}>
            Người gửi mở App FinVault quét mã QR này để chuyển tiền nhanh cho bạn.
          </Text>

          <View style={styles.qrFrame}>
            <QrCodeSvg value={payload} size={220} />
          </View>

          <View style={styles.infoCard}>
            {cleanName ? <Text style={styles.name}>{cleanName}</Text> : null}
            <Text style={styles.account}>
              STK / SĐT: {cleanRecipient || 'Chưa cập nhật'}
            </Text>
          </View>

          <Button label="Đóng" variant="secondary" onPress={onClose} />
        </View>
      </Screen>
    </Modal>
  )
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: spacing.lg,
    paddingTop: spacing.md,
  },
  subtitle: {
    ...typography.label,
    color: colors.textMuted,
    textAlign: 'center',
  },
  qrFrame: {
    backgroundColor: '#FFFFFF',
    borderColor: colors.border,
    borderRadius: radii.card,
    borderWidth: 1,
    padding: spacing.lg,
  },
  infoCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.card,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.md,
    width: '100%',
  },
  name: {
    ...typography.sectionTitle,
    color: colors.text,
  },
  account: {
    ...typography.label,
    color: colors.primary,
    fontWeight: '700',
  },
})
