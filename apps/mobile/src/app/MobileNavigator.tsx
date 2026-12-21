import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Linking, StyleSheet, Text, View } from 'react-native'
import { Wallet, History, QrCode, UserRound } from 'lucide-react-native'
import { Camera, CameraView } from 'expo-camera'
import * as ImagePicker from 'expo-image-picker'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { NavigationContainer, DefaultTheme, useIsFocused, type CompositeScreenProps } from '@react-navigation/native'
import { createBottomTabNavigator, type BottomTabScreenProps } from '@react-navigation/bottom-tabs'
import { createNativeStackNavigator, type NativeStackScreenProps } from '@react-navigation/native-stack'
import { Button } from '../components/Button'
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
import { AdminScreen } from '../features/admin'
import { api, mobileSessionStore } from '../lib/api'
import { colors, sizes, typography } from '../theme/tokens'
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
  role?: string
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
      onScan={() => navigation.navigate('Scan')}
      onHistory={() => navigation.navigate('History')}
      onBill={() => navigation.navigate('Feature', { feature: 'utilities', view: 'bill' })}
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

function SignedInAccountTab({ navigation }: SignedInTabProps<'Account'>) {
  const account = useContext(SignedInAccountContext)
  if (!account) return null

  return (
    <Screen header={<ScreenHeader title={mobileTabs.Account} badge={false} />}>
      {account.firstName ? <Text style={styles.accountName}>{account.firstName}</Text> : null}
      {account.statusMessage ? <Text accessibilityRole="alert" style={styles.body}>{account.statusMessage}</Text> : null}
      <Button label="Hồ sơ cá nhân" variant="secondary" onPress={() => navigation.navigate('Feature', { feature: 'profile', view: 'account' })} />
      <Button label="Xác minh KYC" variant="secondary" onPress={() => navigation.navigate('Feature', { feature: 'profile', view: 'kyc' })} />
      <Button label="Cổng Merchant / Đăng ký" variant="secondary" onPress={() => navigation.navigate('Feature', { feature: 'merchant', view: 'portal' })} />
      {account.role === 'ADMIN' ? (
        <Button label="Quản trị Admin" variant="secondary" onPress={() => navigation.navigate('Feature', { feature: 'admin', view: 'dashboard' })} />
      ) : null}
      <Button label="Thông báo" variant="secondary" onPress={() => navigation.navigate('Feature', { feature: 'notifications', view: 'list' })} />
      <Button label="Mã PIN giao dịch" variant="secondary" disabled={account.signingOut} onPress={() => navigation.navigate('ManagePin')} />
      <Button label="Thiết bị đã đăng nhập" variant="secondary" onPress={() => navigation.navigate('Devices')} />
      <Button label="Đăng xuất" variant="secondary" loading={account.signingOut} loadingLabel="Đang đăng xuất…" onPress={account.onSignOut} />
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
    return <SignedInPaymentScreen ownerId={account.userId} view={target.view} navigation={navigation} />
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
    return <MerchantScreen view={target.view} onBack={navigation.goBack} />
  }
  if (account && target.feature === 'admin') {
    return <AdminScreen view={target.view} onBack={navigation.goBack} />
  }
  if (account && target.feature === 'funding') {
    return <SignedInFundingScreen ownerId={account.userId} view={target.view} navigation={navigation} />
  }
  if (account && target.feature === 'utilities') {
    const openForm = (view: 'phone' | 'bill') => {
      if (target.view !== view) navigation.replace('Feature', { feature: 'utilities', view })
    }
    return (
      <ScreenChrome edges={['top', 'left', 'right', 'bottom']}>
        <UtilitiesScreen
          view={target.view}
          ownerId={account.userId}
          orderId={target.orderId}
          onBack={navigation.goBack}
          onOpenOrderResult={(orderId) => navigation.replace('Feature', { feature: 'utilities', view: 'result', orderId })}
          onOpenHome={() => navigation.popToTop()}
          onRetry={(order) => openForm(order.type === 'TELCO_TOPUP' ? 'phone' : 'bill')}
          actions={[
            { label: 'Nạp điện thoại', onPress: () => openForm('phone') },
            { label: 'Hóa đơn', onPress: () => openForm('bill') },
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

const liveTopupApi = { createTopup: api.topups.create, getTopup: api.topups.getById, listTopups: api.topups.list }
const liveCashOutApi = { createCashOut: api.cashout.create, getCashOut: api.cashout.getById, confirmCashOut: api.cashout.confirm }
const fundingBrowser = { openUrl: Linking.openURL }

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

function SignedInPaymentScreen({ ownerId, view, navigation }: {
  ownerId: string
  view: Extract<FeatureRoute, { feature: 'payment' }>['view']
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

  return (
    <>
      <PaymentScreen
        view={view}
        dataSource={{ mode: 'live', ownerId }}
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
  accountName: { ...typography.screenTitle, color: colors.text },
  body: { ...typography.body, color: colors.text },
  scanTab: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, borderWidth: 4, borderColor: colors.background, alignItems: 'center', justifyContent: 'center', marginTop: -22 },
})
