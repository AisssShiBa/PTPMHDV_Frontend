import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import {
  Bell,
  ChevronRight,
  History,
  KeyRound,
  LogOut,
  QrCode,
  ShieldCheck,
  Smartphone,
  Store,
  Ticket,
  UserRound,
  Wallet,
} from 'lucide-react-native'
import { Camera, CameraView } from 'expo-camera'
import * as ImagePicker from 'expo-image-picker'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { NavigationContainer, DefaultTheme, useIsFocused, type CompositeScreenProps } from '@react-navigation/native'
import { createBottomTabNavigator, type BottomTabScreenProps } from '@react-navigation/bottom-tabs'
import { createNativeStackNavigator, type NativeStackScreenProps } from '@react-navigation/native-stack'
import { Screen, ScreenChrome } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import { ManagePinScreen, PinScreen, TransactionPinScreen, type TransactionPinAuthorization } from '../features/auth'
import { WalletScreen, clearWalletCache, getWalletState, syncWalletAfterOrder } from '../features/wallet'
import { PaymentScreen, clearPaymentFlowCache, type PaymentPinHandlers, type PaymentPinRequest } from '../features/payment'
import { CashOutScreen, FundingScreen, TopupScreen, type CashOutPinRequest } from '../features/funding'
import { ProfileScreen, type KycMediaPickerPort, type KycPickerOutcome } from '../features/profile'
import { NotificationsScreen } from '../features/notifications'
import { UtilitiesScreen } from '../features/utilities'
import { DevicesScreen } from '../features/devices/DevicesScreen'
import { QrScreen, type CameraPermissionState, type QrCameraScannerPort } from '../features/qr'
import { MerchantScreen } from '../features/merchant'
import { VouchersScreen } from '../features/voucher'
import { api, mobileSessionStore } from '../lib/api'
import { colors, radii, sizes, spacing, typography } from '../theme/tokens'
import { FeaturePreview } from './FeaturePreview'
import {
  mobileTabs, MobileFlowContext, nextPreviewStep, type FeatureRoute, type MobileFlowDraft,
  type MobileStackParams, type MobileTabParams, type PreviewStackParams,
} from './navigation'

const Stack = createNativeStackNavigator<MobileStackParams>()
const PreviewStack = createNativeStackNavigator<PreviewStackParams>()
const Tabs = createBottomTabNavigator<MobileTabParams>()
const PreviewActions = createContext<{ onOpenAuth: () => void; onSignOut?: () => void } | null>(null)

type SignedInAccount = {
  userId: string
  firstName?: string
  lastName?: string
  phone?: string
  signingOut: boolean
  statusMessage?: string
  notificationRevision?: number
  onNotificationsRead?: () => void
  onSignOut: () => void
}

const SignedInAccountContext = createContext<SignedInAccount | null>(null)
const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
  },
}
const stackOptions = {
  headerShown: false,
  headerTintColor: colors.text,
  headerBackTitle: 'Quay lại',
  contentStyle: { backgroundColor: colors.background },
}

type TabProps<T extends keyof MobileTabParams> = CompositeScreenProps<
  BottomTabScreenProps<MobileTabParams, T>,
  NativeStackScreenProps<PreviewStackParams, 'MainTabs'>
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
  const { onOpenAuth, onSignOut } = usePreviewActions()
  return (
    <ProfileScreen
      view="account"
      actions={[
        { label: 'Xác minh KYC', onPress: () => navigation.navigate('Feature', { feature: 'profile', view: 'kyc' }) },
        { label: 'Đổi PIN', onPress: () => navigation.navigate('Feature', { feature: 'auth', view: 'change' }) },
        { label: 'Thiết bị (chờ hỗ trợ)', onPress: () => navigation.navigate('Feature', { feature: 'auth', view: 'devices' }) },
        { label: 'Thông báo', onPress: () => navigation.navigate('Feature', { feature: 'notifications', view: 'list' }) },
        { label: 'Danh mục 25 khung', onPress: () => navigation.navigate('Catalog') },
        { label: 'Thử đăng nhập thật', onPress: onOpenAuth },
        { label: 'Đăng xuất', onPress: onSignOut ?? onOpenAuth },
      ]}
    />
  )
}

function TabLayout({ children, hideBarOnScan = false }: { children: ReactNode; hideBarOnScan?: boolean }) {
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
          tabBarStyle: hideBarOnScan && route.name === 'Scan' ? { display: 'none' } : { backgroundColor: colors.surface, borderTopColor: colors.border, height: 64 + insets.bottom, paddingTop: 6, paddingBottom: Math.max(insets.bottom, 6) },
          tabBarItemStyle: { minHeight: sizes.minimumTouchTarget },
          tabBarLabelStyle: typography.caption,
          tabBarIcon: ({ color }) => { const Icon = { Wallet, History, Scan: QrCode, Account: UserRound }[route.name]; return route.name === 'Scan' ? <View style={styles.scanTab}><Icon size={24} color={colors.primaryForeground} strokeWidth={2} /></View> : <Icon size={23} color={color} strokeWidth={1.8} /> },
        })}
      >
        {children}
      </Tabs.Navigator>
    </ScreenChrome>
  )
}

function PreviewTabs() {
  return (
    <TabLayout hideBarOnScan>
      <Tabs.Screen name="Wallet" component={WalletTab} />
      <Tabs.Screen name="History" component={HistoryTab} />
      <Tabs.Screen name="Scan" component={ScanTab} />
      <Tabs.Screen name="Account" component={AccountTab} />
    </TabLayout>
  )
}

function FeatureScreen({ route, navigation }: NativeStackScreenProps<PreviewStackParams, 'Feature'>) {
  const { onOpenAuth } = usePreviewActions()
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

function CatalogScreen({ navigation }: NativeStackScreenProps<PreviewStackParams, 'Catalog'>) {
  return (
    <ScreenChrome edges={['top', 'left', 'right', 'bottom']}>
      <FeaturePreview onExit={() => navigation.goBack()} />
    </ScreenChrome>
  )
}

export function MobilePreviewNavigator({ onOpenAuth }: { onOpenAuth: () => void }) {
  return (
    <PreviewActions.Provider value={{ onOpenAuth }}>
      <NavigationContainer theme={navigationTheme}>
        <PreviewStack.Navigator screenOptions={stackOptions}>
          <PreviewStack.Screen name="MainTabs" component={PreviewTabs} />
          <PreviewStack.Screen name="Feature" component={FeatureScreen} options={{ title: 'Bản mẫu FinVault' }} />
          <PreviewStack.Screen name="Catalog" component={CatalogScreen} options={{ title: 'Danh mục khung' }} />
        </PreviewStack.Navigator>
      </NavigationContainer>
    </PreviewActions.Provider>
  )
}

type SignedInTabProps<T extends keyof MobileTabParams> = CompositeScreenProps<
  BottomTabScreenProps<MobileTabParams, T>,
  NativeStackScreenProps<MobileStackParams, 'MainTabs'>
>

function cameraPermissionState(
  permission: Awaited<ReturnType<typeof Camera.getCameraPermissionsAsync>>
): CameraPermissionState {
  return !permission.granted && !permission.canAskAgain ? 'blocked' : permission.status
}

const liveQrCamera: QrCameraScannerPort = {
  async getPermissionStatus() {
    return cameraPermissionState(await Camera.getCameraPermissionsAsync())
  },
  async requestPermission() {
    return cameraPermissionState(await Camera.requestCameraPermissionsAsync())
  },
}

function pickedKycImage(result: ImagePicker.ImagePickerResult): KycPickerOutcome {
  if (result.canceled) return { status: 'canceled' }
  const asset = result.assets[0]
  return asset ? { status: 'selected', asset } : { status: 'error', message: 'Không tìm thấy ảnh đã chọn.' }
}

const liveKycPicker: KycMediaPickerPort = {
  async pickFromLibrary() {
    return pickedKycImage(await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] }))
  },
  async captureFromCamera() {
    if (!(await ImagePicker.requestCameraPermissionsAsync()).granted) {
      return { status: 'denied', message: 'Bạn đã từ chối quyền truy cập camera.' }
    }
    return pickedKycImage(await ImagePicker.launchCameraAsync({ mediaTypes: ['images'] }))
  },
}

function SignedInScanTab({ navigation }: SignedInTabProps<'Scan'>) {
  const focused = useIsFocused()
  const account = useContext(SignedInAccountContext)
  if (!focused || !account) return null

  return (
    <QrScreen
      camera={liveQrCamera}
      onPaymentSettled={() => {
        const getOwnerId = mobileSessionStore.getUserId
        if (getOwnerId() !== account.userId) return
        void syncWalletAfterOrder(account.userId, { reason: 'merchant' }, {
          walletDeps: { getOwnerId },
          ledgerDeps: { getOwnerId },
        })
      }}
      onQrLoginIntent={undefined}
      onP2pTransferIntent={({ recipient }) => navigation.navigate('Feature', { feature: 'payment', view: 'transfer', recipient })}
      onReturnToWallet={() => navigation.navigate('Wallet')}
      renderCameraView={({ onBarcodeScanned }) => (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => onBarcodeScanned(data)}
        />
      )}
    />
  )
}

function SignedInWalletTab({ navigation }: SignedInTabProps<'Wallet'>) {
  const account = useContext(SignedInAccountContext)
  if (!account) return null
  return (
    <WalletScreen
      view="overview"
      dataSource={{ mode: 'live', ownerId: account.userId }}
      accountName={account.firstName}
      accountPhone={account.phone}
      onScan={() => navigation.navigate('Scan')}
      onHistory={() => navigation.navigate('History')}
      onBill={() => navigation.navigate('Feature', { feature: 'utilities', view: 'bill' })}
      onTravel={() => navigation.navigate('Feature', { feature: 'utilities', view: 'travel' })}
      onVoucher={() => navigation.navigate('Feature', { feature: 'voucher', view: 'list' })}
      onNotifications={() => navigation.navigate('Feature', { feature: 'notifications', view: 'list' })}
      actions={[
        { label: 'Chuyển tiền', onPress: () => navigation.navigate('Feature', { feature: 'payment', view: 'transfer' }) },
        { label: 'Nạp tiền', onPress: () => navigation.navigate('Feature', { feature: 'funding', view: 'topup' }) },
        { label: 'Rút tiền', onPress: () => navigation.navigate('Feature', { feature: 'funding', view: 'cashout' }) },
        { label: 'Tiện ích', onPress: () => navigation.navigate('Feature', { feature: 'utilities', view: 'phone' }) },
      ]}
      onItemPress={(recordId) => navigation.navigate('Feature', { feature: 'wallet', view: 'detail', recordId })}
    />
  )
}

function SignedInHistoryTab({ navigation }: SignedInTabProps<'History'>) {
  const account = useContext(SignedInAccountContext)
  if (!account) return null
  return (
    <WalletScreen
      view="history"
      dataSource={{ mode: 'live', ownerId: account.userId }}
      onItemPress={(recordId) => navigation.navigate('Feature', { feature: 'wallet', view: 'detail', recordId })}
    />
  )
}

function AccountMenuRow({
  icon: Icon,
  title,
  subtitle,
  onPress,
  disabled,
  last,
}: {
  icon: typeof UserRound
  title: string
  subtitle: string
  onPress: () => void
  disabled?: boolean
  last?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuRow,
        !last && styles.menuRowDivider,
        pressed && styles.menuRowPressed,
        disabled && styles.menuRowDisabled,
      ]}
    >
      <View style={styles.menuIconWrap}>
        <Icon size={19} color={colors.primary} />
      </View>
      <View style={styles.menuTextWrap}>
        <Text style={styles.menuTitle}>{title}</Text>
        <Text style={styles.menuSubtitle}>{subtitle}</Text>
      </View>
      <ChevronRight size={18} color={colors.textMuted} />
    </Pressable>
  )
}

function SignedInAccountTab({ navigation }: SignedInTabProps<'Account'>) {
  const account = useContext(SignedInAccountContext)
  if (!account) return null

  const fullName = [account.lastName, account.firstName].filter(Boolean).join(' ').trim() || 'Thành viên FinVault'
  const initial = (account.firstName?.trim()?.[0] || fullName[0] || 'F').toUpperCase()

  return (
    <Screen header={<ScreenHeader title={mobileTabs.Account} badge={false} />}>
      <Pressable
        accessibilityRole="button"
        onPress={() => navigation.navigate('Feature', { feature: 'profile', view: 'account' })}
        style={({ pressed }) => [styles.profileCard, pressed && styles.menuRowPressed]}
      >
        <View style={styles.profileAvatar}>
          <Text style={styles.profileAvatarText}>{initial}</Text>
        </View>
        <View style={styles.menuTextWrap}>
          <Text style={styles.profileName}>{fullName}</Text>
          <Text style={styles.profileMeta}>
            {account.phone ? `STK: ${account.phone}` : 'Ví điện tử cá nhân FinVault'}
          </Text>
        </View>
        <ChevronRight size={20} color={colors.primaryForeground} />
      </Pressable>

      {account.statusMessage ? (
        <Text accessibilityRole="alert" style={styles.body}>{account.statusMessage}</Text>
      ) : null}

      <View style={styles.menuGroup}>
        <Text style={styles.menuGroupLabel}>Tài khoản &amp; Dịch vụ</Text>
        <View style={styles.menuCard}>
          <AccountMenuRow
            icon={UserRound}
            title="Hồ sơ cá nhân"
            subtitle="Thông tin tài khoản & liên hệ"
            onPress={() => navigation.navigate('Feature', { feature: 'profile', view: 'account' })}
          />
          <AccountMenuRow
            icon={ShieldCheck}
            title="Xác minh KYC"
            subtitle="Định danh để nâng hạn mức ví"
            onPress={() => navigation.navigate('Feature', { feature: 'profile', view: 'kyc' })}
          />
          <AccountMenuRow
            icon={Store}
            title="Cổng Merchant / Đăng ký"
            subtitle="Quản lý cửa hàng & mã QR thu tiền"
            onPress={() => navigation.navigate('Feature', { feature: 'merchant', view: 'portal' })}
          />
          <AccountMenuRow
            icon={Ticket}
            title="Kho Voucher & Ưu đãi"
            subtitle="Lưu mã giảm giá nạp ĐT, hóa đơn & đặt vé"
            onPress={() => navigation.navigate('Feature', { feature: 'voucher', view: 'list' })}
            last
          />
        </View>
      </View>

      <View style={styles.menuGroup}>
        <Text style={styles.menuGroupLabel}>Bảo mật &amp; Tiện ích</Text>
        <View style={styles.menuCard}>
          <AccountMenuRow
            icon={KeyRound}
            title="Mã PIN giao dịch"
            subtitle="Thiết lập hoặc đổi mã PIN 6 số"
            disabled={account.signingOut}
            onPress={() => navigation.navigate('ManagePin')}
          />
          <AccountMenuRow
            icon={Smartphone}
            title="Thiết bị đã đăng nhập"
            subtitle="Quản lý phiên đăng nhập trên thiết bị"
            onPress={() => navigation.navigate('Devices')}
          />
          <AccountMenuRow
            icon={Bell}
            title="Thông báo"
            subtitle="Biến động số dư & tin hệ thống"
            onPress={() => navigation.navigate('Feature', { feature: 'notifications', view: 'list' })}
            last
          />
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        disabled={account.signingOut}
        onPress={account.onSignOut}
        style={({ pressed }) => [styles.logoutButton, pressed && styles.menuRowPressed]}
      >
        <LogOut size={18} color={colors.error} />
        <Text style={styles.logoutText}>
          {account.signingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}
        </Text>
      </Pressable>
    </Screen>
  )
}

function SignedInTabs() {
  return (
    <TabLayout hideBarOnScan>
      <Tabs.Screen name="Wallet" component={SignedInWalletTab} />
      <Tabs.Screen name="History" component={SignedInHistoryTab} />
      <Tabs.Screen name="Scan" component={SignedInScanTab} />
      <Tabs.Screen name="Account" component={SignedInAccountTab} />
    </TabLayout>
  )
}

function SignedInFeature({ route, navigation }: NativeStackScreenProps<MobileStackParams, 'Feature'>) {
  const account = useContext(SignedInAccountContext)
  const target = route.params
  if (account && target.feature === 'wallet') {
    return (
      <WalletScreen
        view={target.view}
        recordId={target.recordId}
        dataSource={{ mode: 'live', ownerId: account.userId }}
        onBack={navigation.goBack}
      />
    )
  }
  if (account && target.feature === 'payment' && !target.origin) {
    return <SignedInPaymentScreen ownerId={account.userId} view={target.view} initialRecipient={target.recipient} navigation={navigation} />
  }
  if (account && target.feature === 'profile') {
    return (
      <ScreenChrome edges={['top', 'left', 'right', 'bottom']}>
        <ProfileScreen
          view={target.view}
          authUserId={account.userId}
          picker={liveKycPicker}
          onBack={navigation.goBack}
          actions={target.view === 'account' ? [{
            label: 'Xác minh KYC',
            onPress: () => navigation.push('Feature', { feature: 'profile', view: 'kyc' }),
          }] : undefined}
        />
      </ScreenChrome>
    )
  }
  if (account && target.feature === 'notifications') {
    return (
      <ScreenChrome edges={['top', 'left', 'right', 'bottom']}>
        <NotificationsScreen
          view={target.view}
          ownerId={account.userId}
          refreshRevision={account.notificationRevision}
          onRead={account.onNotificationsRead}
          onBack={navigation.goBack}
        />
      </ScreenChrome>
    )
  }
  if (account && target.feature === 'merchant') {
    return <MerchantScreen view={target.view} onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.replace('MainTabs'))} />
  }
  if (account && target.feature === 'voucher') {
    return (
      <ScreenChrome edges={['top', 'left', 'right', 'bottom']}>
        <VouchersScreen onBack={navigation.goBack} />
      </ScreenChrome>
    )
  }
  if (account && target.feature === 'funding') {
    return <SignedInFundingScreen ownerId={account.userId} view={target.view} navigation={navigation} />
  }
  if (account && target.feature === 'utilities') {
    const openForm = (view: 'phone' | 'bill' | 'travel') => {
      if (target.view !== view) navigation.replace('Feature', { feature: 'utilities', view })
    }
    const fullName = [account.lastName, account.firstName].filter(Boolean).join(' ').trim()
    return (
      <ScreenChrome edges={['top', 'left', 'right', 'bottom']}>
        <UtilitiesScreen
          view={target.view}
          ownerId={account.userId}
          accountPhone={account.phone}
          accountName={fullName || undefined}
          orderId={target.orderId}
          onBack={navigation.goBack}
          onOpenOrderResult={(orderId) => navigation.replace('Feature', { feature: 'utilities', view: 'result', orderId })}
          onOpenHome={() => navigation.popToTop()}
          onRetry={(order) => openForm(order.type === 'TELCO_TOPUP' ? 'phone' : 'bill')}
          actions={[
            { label: 'Nạp điện thoại', onPress: () => openForm('phone') },
            { label: 'Hóa đơn', onPress: () => openForm('bill') },
            { label: 'Đặt vé', onPress: () => openForm('travel') },
          ]}
        />
      </ScreenChrome>
    )
  }
  return (
    <Screen header={<ScreenHeader title="Tính năng" onBack={navigation.goBack} badge={false} />}>
      <Text style={styles.body}>Tính năng này đang chờ kết nối.</Text>
    </Screen>
  )
}

type PendingPaymentPin = { request: PaymentPinRequest; handlers: PaymentPinHandlers }

const liveTopupApi = {
  createTopup: (amount: string, idempotencyKey: string, signal?: AbortSignal, provider?: 'vnpay' | 'payos') =>
    api.topups.create(amount, idempotencyKey, signal, provider),
  getTopup: api.topups.getById,
  listTopups: api.topups.list,
}
const liveCashOutApi = { createCashOut: api.cashout.create, getCashOut: api.cashout.getById, confirmCashOut: api.cashout.confirm }
const fundingBrowser = { openUrl: (url: string) => Linking.openURL(url) }

function SignedInFundingScreen({ ownerId, view, navigation }: {
  ownerId: string
  view: Extract<FeatureRoute, { feature: 'funding' }>['view']
  navigation: NativeStackScreenProps<MobileStackParams, 'Feature'>['navigation']
}) {
  const [pin, setPin] = useState<CashOutPinRequest | null>(null)
  const resolvePin = useRef<((value: string | null) => void) | null>(null)
  const wallet = getWalletState(ownerId).data
  const getOwnerId = mobileSessionStore.getUserId

  const finishPin = useCallback((token: string | null) => {
    const resolve = resolvePin.current
    resolvePin.current = null
    setPin(null)
    resolve?.(token)
  }, [])

  useEffect(() => {
    const unsubscribe = navigation.addListener('blur', () => finishPin(null))
    return () => {
      unsubscribe()
      resolvePin.current?.(null)
      resolvePin.current = null
    }
  }, [finishPin, navigation])

  const requestPin = useCallback((request: CashOutPinRequest) => {
    if (resolvePin.current || !navigation.isFocused() || getOwnerId() !== ownerId) return Promise.resolve(null)
    return new Promise<string | null>((resolve) => {
      resolvePin.current = resolve
      setPin(request)
    })
  }, [getOwnerId, navigation, ownerId])

  const refreshTopup = useCallback(() => {
    if (getOwnerId() === ownerId) void syncWalletAfterOrder(ownerId, { reason: 'topup' }, { walletDeps: { getOwnerId } })
  }, [getOwnerId, ownerId])
  const refreshCashOut = useCallback(() => {
    if (getOwnerId() === ownerId) void syncWalletAfterOrder(ownerId, { reason: 'cashout' }, { walletDeps: { getOwnerId } })
  }, [getOwnerId, ownerId])

  const returnToWallet = () => navigation.popTo('MainTabs', { screen: 'Wallet' })

  return (
    <ScreenChrome edges={['top', 'left', 'right', 'bottom']}>
      {view === 'topup' || view === 'topup-result' ? (
        <TopupScreen api={liveTopupApi} browser={fundingBrowser} availableBalance={wallet?.availableBalance}
          onBack={navigation.goBack} onReturnToWallet={returnToWallet} onApproved={refreshTopup}
          onOpenHistory={() => navigation.popTo('MainTabs', { screen: 'History' })} />
      ) : (
        <CashOutScreen api={liveCashOutApi} authUserId={ownerId} availableBalance={wallet?.availableBalance}
          dailyRemainingLimit={wallet?.limits.dailyRemaining ?? undefined} onBack={navigation.goBack}
          onReturnToWallet={returnToWallet} onRequestPin={requestPin} onSettled={refreshCashOut} />
      )}
      {pin ? (
        <TransactionPinScreen request={{ ...pin, origin: 'cashout' }} onCancel={() => finishPin(null)}
          onSuccess={(proof) => finishPin(
            proof.paymentId === pin.paymentId && proof.amount === pin.amount && proof.expiresAt > Date.now()
              && getOwnerId() === ownerId ? proof.transactionToken : null,
          )} />
      ) : null}
    </ScreenChrome>
  )
}

function SignedInPaymentScreen({ ownerId, view, initialRecipient, navigation }: {
  ownerId: string
  view: Extract<FeatureRoute, { feature: 'payment' }>['view']
  initialRecipient?: string
  navigation: NativeStackScreenProps<MobileStackParams, 'Feature'>['navigation']
}) {
  const [pin, setPin] = useState<PendingPaymentPin | null>(null)
  const activePin = useRef<PendingPaymentPin | null>(null)
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    const unsubscribe = navigation.addListener('blur', () => {
      const pending = activePin.current
      activePin.current = null
      setPin(null)
      pending?.handlers.cancel()
    })
    return () => {
      mounted.current = false
      unsubscribe()
      const pending = activePin.current
      activePin.current = null
      pending?.handlers.cancel()
    }
  }, [navigation])

  const requestPin = useCallback((request: PaymentPinRequest, handlers: PaymentPinHandlers) => {
    if (!mounted.current || !navigation.isFocused()) {
      handlers.cancel()
      return
    }
    if (activePin.current?.request.requestId === request.requestId) return
    const pending = { request, handlers }
    activePin.current = pending
    setPin(pending)
  }, [navigation])

  const finishPin = (pending: PendingPaymentPin, proof?: TransactionPinAuthorization) => {
    if (activePin.current !== pending) return
    activePin.current = null
    setPin(null)
    if (proof && proof.paymentId === pending.request.paymentId && proof.amount === pending.request.amount &&
        proof.expiresAt > Date.now()) {
      pending.handlers.submitToken(proof.transactionToken)
    } else {
      pending.handlers.cancel()
    }
  }

  const account = useContext(SignedInAccountContext)
  const senderFullName = [account?.lastName, account?.firstName].filter(Boolean).join(' ').trim()

  return (
    <>
      <PaymentScreen
        view={view}
        dataSource={{ mode: 'live', ownerId }}
        senderName={senderFullName || undefined}
        initialRecipient={initialRecipient}
        onBack={navigation.goBack}
        onNext={() => navigation.push('Feature', { feature: 'payment', view: 'quote' })}
        onRequestPin={requestPin}
        actions={[
          { label: 'Về Ví', onPress: () => navigation.popTo('MainTabs', { screen: 'Wallet' }) },
          { label: 'Lịch sử giao dịch', onPress: () => navigation.popTo('MainTabs', { screen: 'History' }) },
        ]}
      />
      {pin ? (
        <TransactionPinScreen
          key={pin.request.requestId}
          request={{
            origin: 'payment',
            paymentId: pin.request.paymentId,
            amount: pin.request.amount,
            recipientLabel: pin.request.recipientMaskedName,
          }}
          onSuccess={(proof) => finishPin(pin, proof)}
          onCancel={() => finishPin(pin)}
        />
      ) : null}
    </>
  )
}

function ManagePinRoute({ navigation }: NativeStackScreenProps<MobileStackParams, 'ManagePin'>) {
  return <ManagePinScreen onDone={navigation.goBack} />
}

function DevicesRoute({ navigation }: NativeStackScreenProps<MobileStackParams, 'Devices'>) {
  return (
    <ScreenChrome edges={['top', 'left', 'right', 'bottom']}>
      <DevicesScreen onBack={() => navigation.goBack()} />
    </ScreenChrome>
  )
}

export function AuthenticatedNavigator(account: SignedInAccount) {
  const [draft, setDraft] = useState<MobileFlowDraft | null>(null)
  const { userId } = account
  useEffect(() => () => {
    clearPaymentFlowCache(userId)
    clearWalletCache()
  }, [userId])
  return (
    <SignedInAccountContext.Provider value={account}>
      <MobileFlowContext.Provider value={{ draft, setDraft }}>
        <NavigationContainer theme={navigationTheme}>
          <Stack.Navigator screenOptions={stackOptions}>
            <Stack.Screen name="MainTabs" component={SignedInTabs} />
            <Stack.Screen name="Feature" component={SignedInFeature} />
            <Stack.Screen name="ManagePin" component={ManagePinRoute} />
            <Stack.Screen name="Devices" component={DevicesRoute} />
          </Stack.Navigator>
        </NavigationContainer>
      </MobileFlowContext.Provider>
    </SignedInAccountContext.Provider>
  )
}

const styles = StyleSheet.create({
  body: { ...typography.body, color: colors.text },
  scanTab: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, borderWidth: 4, borderColor: colors.background, alignItems: 'center', justifyContent: 'center', marginTop: -22 },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.primary,
    borderRadius: radii.card,
    padding: spacing.lg,
  },
  profileAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileAvatarText: {
    ...typography.screenTitle,
    color: colors.primaryForeground,
  },
  profileName: {
    ...typography.sectionTitle,
    color: colors.primaryForeground,
  },
  profileMeta: {
    ...typography.caption,
    color: 'rgba(255,255,255,0.85)',
  },
  menuGroup: {
    gap: spacing.xs,
  },
  menuGroupLabel: {
    ...typography.caption,
    color: colors.textMuted,
    fontWeight: '600',
    textTransform: 'uppercase',
    paddingHorizontal: spacing.xs,
  },
  menuCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  menuRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  menuRowPressed: {
    opacity: 0.78,
  },
  menuRowDisabled: {
    opacity: 0.5,
  },
  menuIconWrap: {
    width: 36,
    height: 36,
    borderRadius: radii.control,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTextWrap: {
    flex: 1,
    gap: 2,
  },
  menuTitle: {
    ...typography.button,
    color: colors.text,
  },
  menuSubtitle: {
    ...typography.caption,
    color: colors.textMuted,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.errorBackground,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: 'rgba(220, 38, 38, 0.25)',
    paddingVertical: spacing.md,
  },
  logoutText: {
    ...typography.button,
    color: colors.error,
  },
})
