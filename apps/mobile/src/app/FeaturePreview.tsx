import { useEffect, useState } from 'react'
import { BackHandler, StyleSheet, Text, View } from 'react-native'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { PinScreen, pinViews } from '../features/auth'
import { WalletScreen, walletViews } from '../features/wallet'
import { PaymentScreen, paymentViews } from '../features/payment'
import { FundingScreen, fundingViews } from '../features/funding'
import { ProfileScreen, profileViews } from '../features/profile'
import { NotificationsScreen, notificationsViews } from '../features/notifications'
import { UtilitiesScreen, utilitiesViews } from '../features/utilities'
import { QrScreen, qrViews } from '../features/qr'
import { colors, radii, spacing, typography } from '../theme/tokens'
import { nextPreviewStep, type FeatureRoute } from './navigation'

const sections: readonly {
  title: string
  items: readonly { label: string; route: FeatureRoute }[]
}[] = [
  { title: 'Auth · PIN và thiết bị', items: pinViews.map(({ id, label }) => ({ label, route: { feature: 'auth', view: id } })) },
  { title: 'Wallet · Ví và lịch sử', items: walletViews.map(({ id, label, ...context }) => ({ label, route: { feature: 'wallet', view: id, ...context } })) },
  { title: 'Payment · Chuyển tiền', items: paymentViews.map(({ id, label }) => ({ label, route: { feature: 'payment', view: id } })) },
  { title: 'Funding · Nạp và rút', items: fundingViews.map(({ id, label }) => ({ label, route: { feature: 'funding', view: id } })) },
  { title: 'Profile · Hồ sơ và KYC', items: profileViews.map(({ id, label }) => ({ label, route: { feature: 'profile', view: id } })) },
  { title: 'Notifications · Thông báo', items: notificationsViews.map(({ id, label }) => ({ label, route: { feature: 'notifications', view: id } })) },
  { title: 'Utilities · Tiện ích', items: utilitiesViews.map(({ id, label }) => ({ label, route: { feature: 'utilities', view: id } })) },
  { title: 'QR · Quét và xác nhận', items: qrViews.map(({ id, label }) => ({ label, route: { feature: 'qr', view: id } })) },
]

export function FeaturePreview({ onExit }: { onExit: () => void }) {
  const [route, setRoute] = useState<FeatureRoute | null>(null)
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (route) setRoute(null)
      else onExit()
      return true
    })
    return () => subscription.remove()
  }, [route, onExit])

  if (route) {
    const next = nextPreviewStep(route)
    const navigation = { onBack: () => setRoute(null), backLabel: 'Danh sách màn', onExit, onNext: next ? () => setRoute(next.route) : undefined, nextLabel: next?.label }
    switch (route.feature) {
      case 'auth': return <PinScreen key={route.view} view={route.view} origin={route.origin} {...navigation} />
      case 'wallet': return <WalletScreen key={route.view} view={route.view} recordId={route.recordId} {...navigation} onItemPress={(recordId) => setRoute({ feature: 'wallet', view: 'detail', recordId })} />
      case 'payment': return <PaymentScreen key={route.view} view={route.view} origin={route.origin} {...navigation} />
      case 'funding': return <FundingScreen key={route.view} view={route.view} {...navigation} />
      case 'profile': return <ProfileScreen key={route.view} view={route.view} {...navigation} />
      case 'notifications': return <NotificationsScreen key={route.view} view={route.view} {...navigation} />
      case 'utilities': return <UtilitiesScreen key={route.view} view={route.view} origin={route.origin} {...navigation} />
      case 'qr': return <QrScreen key={route.view} view={route.view} {...navigation} />
    }
  }

  return (
    <Screen avoidKeyboard={false} testID="feature-preview-menu">
      <Text accessibilityRole="header" style={styles.title}>Khung mobile FinVault</Text>
      <Text style={styles.body}>
        Tám feature · 25 khung xem trước. Đăng nhập/đăng ký thật nằm ở luồng xác thực hiện có.
        Các màn đã có bố cục riêng theo Stitch. Dữ liệu và thao tác nghiệp vụ vẫn là mẫu.
      </Text>
      <Button label="Thoát bản mẫu" variant="secondary" onPress={onExit} />
      {sections.map((section) => (
        <View key={section.title} style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>{section.title}</Text>
          {section.items.map((item) => (
            <Button
              key={item.route.view}
              label={item.label}
              variant="secondary"
              onPress={() => setRoute(item.route)}
            />
          ))}
        </View>
      ))}
    </Screen>
  )
}

const styles = StyleSheet.create({
  title: { ...typography.screenTitle, color: colors.text },
  body: { ...typography.body, color: colors.textMuted },
  sectionTitle: { ...typography.sectionTitle, color: colors.text },
  section: { backgroundColor: colors.surface, borderRadius: radii.card, gap: spacing.md, padding: spacing.lg },
})
