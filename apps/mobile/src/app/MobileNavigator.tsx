import { createContext, useContext } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Wallet, History, QrCode, UserRound } from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { NavigationContainer, DefaultTheme, type CompositeScreenProps } from '@react-navigation/native'
import { createBottomTabNavigator, type BottomTabScreenProps } from '@react-navigation/bottom-tabs'
import { createNativeStackNavigator, type NativeStackScreenProps } from '@react-navigation/native-stack'
import { ScreenChrome } from '../components/Screen'
import { PinScreen } from '../features/auth'
import { WalletScreen } from '../features/wallet'
import { PaymentScreen } from '../features/payment'
import { FundingScreen } from '../features/funding'
import { ProfileScreen } from '../features/profile'
import { NotificationsScreen } from '../features/notifications'
import { UtilitiesScreen } from '../features/utilities'
import { DevicesScreen } from '../features/devices/DevicesScreen'
import { QrScreen } from '../features/qr'
import { colors, sizes, typography } from '../theme/tokens'
import { FeaturePreview } from './FeaturePreview'
import { mobileTabs, nextPreviewStep, type FeatureRoute, type MobileStackParams, type MobileTabParams } from './navigation'

const Stack = createNativeStackNavigator<MobileStackParams>()
const Tabs = createBottomTabNavigator<MobileTabParams>()
const PreviewActions = createContext<{
  onOpenAuth: () => void
  userId?: string
  onSignOut?: () => void
  onOpenPreview?: () => void
  statusMessage?: string
} | null>(null)

type TabProps<T extends keyof MobileTabParams> = CompositeScreenProps<
  BottomTabScreenProps<MobileTabParams, T>,
  NativeStackScreenProps<MobileStackParams, 'MainTabs'>
>

function usePreviewActions() {
  const actions = useContext(PreviewActions)
  if (!actions) throw new Error('Missing mobile preview actions')
  return actions
}

function WalletTab({ navigation }: TabProps<'Wallet'>) {
  const open = (route: FeatureRoute) => navigation.navigate('Feature', route)
  return (
    <WalletScreen
      view="overview"
      onScan={() => navigation.navigate('Scan')}
      onHistory={() => navigation.navigate('History')}
      onBill={() => open({ feature: 'utilities', view: 'bill' })}
      onNotifications={() => open({ feature: 'notifications', view: 'list' })}
      actions={[
        { label: 'Chuyển tiền', onPress: () => open({ feature: 'payment', view: 'transfer' }) },
        { label: 'Nạp tiền', onPress: () => open({ feature: 'funding', view: 'topup' }) },
        { label: 'Rút tiền', onPress: () => open({ feature: 'funding', view: 'cashout' }) },
        { label: 'Tiện ích', onPress: () => open({ feature: 'utilities', view: 'phone' }) },
      ]}
      onItemPress={(recordId) => open({ feature: 'wallet', view: 'detail', recordId })}
    />
  )
}

function HistoryTab({ navigation }: TabProps<'History'>) {
  return <WalletScreen view="history" onItemPress={(recordId) => navigation.navigate('Feature', { feature: 'wallet', view: 'detail', recordId })} />
}

function ScanTab({ navigation }: TabProps<'Scan'>) {
  return (
    <QrScreen
      view="scan"
      onBack={() => navigation.navigate('Wallet')}
      actions={[
        { label: 'Quyền camera (mẫu)', onPress: () => navigation.navigate('Feature', { feature: 'qr', view: 'permission' }) },
        { label: 'QR thanh toán (mẫu)', onPress: () => navigation.navigate('Feature', { feature: 'qr', view: 'merchant-confirm' }) },
        { label: 'QR đăng nhập Web (mẫu)', onPress: () => navigation.navigate('Feature', { feature: 'qr', view: 'login-confirm' }) },
      ]}
    />
  )
}

function AccountTab({ navigation }: TabProps<'Account'>) {
  const { onOpenAuth, userId, onSignOut, onOpenPreview, statusMessage } = usePreviewActions()
  const actions = userId
    ? [
        { label: 'Xác minh KYC', onPress: () => navigation.navigate('Feature', { feature: 'profile', view: 'kyc' }) },
        { label: 'Đổi PIN', onPress: () => navigation.navigate('Feature', { feature: 'auth', view: 'change' }) },
        { label: 'Thiết bị đã đăng nhập', onPress: () => navigation.navigate('Devices') },
        { label: 'Thông báo', onPress: () => navigation.navigate('Feature', { feature: 'notifications', view: 'list' }) },
        { label: 'Đăng xuất', onPress: () => onSignOut?.() },
        ...(onOpenPreview ? [{ label: 'Xem bản mẫu mobile', onPress: onOpenPreview }] : []),
      ]
    : [
        { label: 'Xác minh KYC', onPress: () => navigation.navigate('Feature', { feature: 'profile', view: 'kyc' }) },
        { label: 'Đổi PIN', onPress: () => navigation.navigate('Feature', { feature: 'auth', view: 'change' }) },
        { label: 'Thiết bị (chờ hỗ trợ)', onPress: () => navigation.navigate('Feature', { feature: 'auth', view: 'devices' }) },
        { label: 'Thông báo', onPress: () => navigation.navigate('Feature', { feature: 'notifications', view: 'list' }) },
        { label: 'Danh mục 25 khung', onPress: () => navigation.navigate('Catalog') },
        { label: 'Thử đăng nhập thật', onPress: onOpenAuth },
      ]
  return (
    <View style={styles.accountRoot}>
      {statusMessage ? <Text accessibilityRole="alert" style={styles.accountNotice}>{statusMessage}</Text> : null}
      <View style={styles.accountBody}>
        <ProfileScreen view="account" authUserId={userId} actions={actions} />
      </View>
    </View>
  )
}

function MainTabs() {
  const insets = useSafeAreaInsets()
  return (
    <ScreenChrome edges={['top', 'left', 'right']}>
      <Tabs.Navigator
        initialRouteName="Wallet"
        backBehavior="history"
        screenOptions={({ route }) => ({
          title: mobileTabs[route.name],
          headerShown: false,
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarHideOnKeyboard: true,
          tabBarStyle: route.name === 'Scan' ? { display: 'none' } : { backgroundColor: colors.surface, borderTopColor: colors.border, height: 64 + insets.bottom, paddingTop: 6, paddingBottom: Math.max(insets.bottom, 6) },
          tabBarItemStyle: { minHeight: sizes.minimumTouchTarget },
          tabBarLabelStyle: typography.caption,
          tabBarIcon: ({ color }) => { const Icon = { Wallet, History, Scan: QrCode, Account: UserRound }[route.name]; return route.name === 'Scan' ? <View style={styles.scanTab}><Icon size={24} color={colors.primaryForeground} strokeWidth={2} /></View> : <Icon size={23} color={color} strokeWidth={1.8} /> },
        })}
      >
        <Tabs.Screen name="Wallet" component={WalletTab} />
        <Tabs.Screen name="History" component={HistoryTab} />
        <Tabs.Screen name="Scan" component={ScanTab} />
        <Tabs.Screen name="Account" component={AccountTab} />
      </Tabs.Navigator>
    </ScreenChrome>
  )
}

function FeatureScreen({ route, navigation }: NativeStackScreenProps<MobileStackParams, 'Feature'>) {
  const { onOpenAuth, userId } = usePreviewActions()
  const target = route.params
  const next = nextPreviewStep(target)
  const callbacks = {
    onBack: () => navigation.goBack(),
    onExit: onOpenAuth,
    onNext: next ? () => navigation.push('Feature', next.route) : undefined,
    nextLabel: next?.label,
  }
  const actions = [
    ...(target.feature === 'utilities' ? [
      { label: 'Nạp điện thoại', onPress: () => navigation.push('Feature', { feature: 'utilities', view: 'phone' }) },
      { label: 'Hóa đơn', onPress: () => navigation.push('Feature', { feature: 'utilities', view: 'bill' }) },
    ] : []),
    ...(target.view.includes('result') ? [
      { label: 'Về Ví (mẫu)', onPress: () => navigation.navigate('MainTabs', { screen: 'Wallet' }) },
      { label: 'Xem Lịch sử (mẫu)', onPress: () => navigation.navigate('MainTabs', { screen: 'History' }) },
    ] : []),
  ]

  let content
  switch (target.feature) {
    case 'auth': content = <PinScreen view={target.view} origin={target.origin} {...callbacks} />; break
    case 'wallet': content = (
      <WalletScreen
        view={target.view}
        recordId={target.recordId}
        {...callbacks}
        onItemPress={(recordId) => navigation.push('Feature', { feature: 'wallet', view: 'detail', recordId })}
      />
    ); break
    case 'payment': content = <PaymentScreen view={target.view} origin={target.origin} {...callbacks} actions={actions} />; break
    case 'funding': content = <FundingScreen view={target.view} {...callbacks} actions={actions} />; break
    case 'profile': content = <ProfileScreen view={target.view} {...callbacks} />; break
    case 'notifications': content = <NotificationsScreen view={target.view} {...callbacks} />; break
    case 'utilities': content = (
      <UtilitiesScreen
        view={target.view}
        origin={target.origin}
        ownerId={userId}
        orderId={target.orderId}
        onOpenOrderResult={(orderId) => navigation.push('Feature', { feature: 'utilities', view: 'result', origin: target.view === 'bill' ? 'bill' : 'telco', orderId })}
        onOpenHome={() => navigation.navigate('MainTabs', { screen: 'Wallet' })}
        onRetry={(order) => navigation.push('Feature', { feature: 'utilities', view: order.type === 'TELCO_TOPUP' ? 'phone' : 'bill' })}
        {...callbacks}
        actions={actions}
      />
    ); break
    case 'qr': content = <QrScreen view={target.view} {...callbacks} />; break
  }
  return <ScreenChrome edges={['top', 'left', 'right', 'bottom']}>{content}</ScreenChrome>
}

function CatalogScreen({ navigation }: NativeStackScreenProps<MobileStackParams, 'Catalog'>) {
  return (
    <ScreenChrome edges={['top', 'left', 'right', 'bottom']}>
      <FeaturePreview onExit={() => navigation.goBack()} />
    </ScreenChrome>
  )
}

function DevicesPage({ navigation }: NativeStackScreenProps<MobileStackParams, 'Devices'>) {
  return (
    <ScreenChrome edges={['top', 'left', 'right', 'bottom']}>
      <DevicesScreen onBack={() => navigation.goBack()} />
    </ScreenChrome>
  )
}

export function MobileNavigator({ onOpenAuth, userId, onSignOut, onOpenPreview, statusMessage }: {
  onOpenAuth: () => void
  userId?: string
  onSignOut?: () => void
  onOpenPreview?: () => void
  statusMessage?: string
}) {
  return (
    <PreviewActions.Provider value={{ onOpenAuth, userId, onSignOut, onOpenPreview, statusMessage }}>
      <NavigationContainer theme={{ ...DefaultTheme, colors: { ...DefaultTheme.colors, primary: colors.primary, background: colors.background, card: colors.surface, text: colors.text, border: colors.border } }}>
        <Stack.Navigator screenOptions={{ headerShown: false, headerTintColor: colors.text, headerBackTitle: 'Quay lại', contentStyle: { backgroundColor: colors.background } }}>
          <Stack.Screen name="MainTabs" component={MainTabs} options={{ headerShown: false }} />
          <Stack.Screen name="Feature" component={FeatureScreen} options={{ title: 'Bản mẫu FinVault' }} />
          <Stack.Screen name="Devices" component={DevicesPage} options={{ title: 'Thiết bị đã đăng nhập' }} />
          <Stack.Screen name="Catalog" component={CatalogScreen} options={{ title: 'Danh mục khung' }} />
        </Stack.Navigator>
      </NavigationContainer>
    </PreviewActions.Provider>
  )
}

const styles = StyleSheet.create({
  accountRoot: { flex: 1 },
  accountBody: { flex: 1 },
  accountNotice: { ...typography.caption, color: colors.error, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: colors.errorBackground },
  scanTab: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, borderWidth: 4, borderColor: colors.background, alignItems: 'center', justifyContent: 'center', marginTop: -22 },
})
