import { useEffect, useState } from 'react'
import { ActivityIndicator, AppState, Platform, StyleSheet, Text } from 'react-native'
import { ApiError } from '@finvault/api-client'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { RegisterScreen, SignInScreen, useAuthSession } from '../features/auth'
import { useNotificationSummary, NotificationRealtime } from '../features/notifications'
import { syncWalletAfterOrder } from '../features/wallet'
import { getOrCreateDeviceId, registerDevice } from '../features/devices/devices.adapter'
import { baseURL, mobileSessionStore } from '../lib/api'
import { errorMessage } from '../lib/errors'
import { colors, typography } from '../theme/tokens'
import { getDevicePlatform } from '../features/devices/devices.presentation'
import { AuthenticatedNavigator, MobilePreviewNavigator } from './MobileNavigator'
import { AdminNavigator } from './AdminNavigator'
import { resolveStartMode } from './navigation'
import { createKycWalletRefresh } from './kycWalletRefresh'

export function AppRoot() {
  const [mode, setMode] = useState(() => resolveStartMode(__DEV__, process.env.EXPO_PUBLIC_START_MODE))
  if (__DEV__ && mode === 'preview') {
    return <MobilePreviewNavigator onOpenAuth={() => setMode('auth')} />
  }
  return <AuthenticatedApp onPreview={__DEV__ ? () => setMode('preview') : undefined} />
}

function AuthenticatedApp({ onPreview }: { onPreview?: () => void }) {
  const auth = useAuthSession()
  const ownerId = auth.session?.user.id ?? null
  const notifications = useNotificationSummary(ownerId)
  const refreshNotifications = notifications.refresh
  const [authScreen, setAuthScreen] = useState<'signin' | 'signup'>('signin')
  const [username, setUsername] = useState('')
  const [realtimeError, setRealtimeError] = useState('')
  const [notificationRevision, setNotificationRevision] = useState(0)

  useEffect(() => {
    if (!ownerId) return
    let active = true
    let realtime: NotificationRealtime | null = null
    const getOwnerId = mobileSessionStore.getUserId
    const isCurrentOwner = () => active && getOwnerId() === ownerId
    const refreshWallet = () => {
      void syncWalletAfterOrder(ownerId, { reason: 'kyc' }, { walletDeps: { getOwnerId } })
    }
    const kycRefresh = createKycWalletRefresh(ownerId, () => isCurrentOwner() && AppState.currentState === 'active', refreshWallet)
    const resetErrorTimer = setTimeout(() => setRealtimeError(''), 0)
    void (async () => {
      try {
        const deviceId = await getOrCreateDeviceId()
        if (!isCurrentOwner()) return
        await registerDevice(deviceId, getDevicePlatform(Platform.OS))
        if (!isCurrentOwner()) return
        realtime = new NotificationRealtime({
          baseUrl: baseURL,
          deviceId,
          onNotification: (notification) => {
            if (!isCurrentOwner() || notification.userId !== ownerId) return
            void refreshNotifications()
            setNotificationRevision((revision) => revision + 1)
            kycRefresh.onNotification(notification)
          },
          onError: (caught) => {
            if (!isCurrentOwner()) return
            if (caught instanceof ApiError) {
              if (caught.code === 'DEVICE_LIMIT_REACHED') {
                setRealtimeError('Thiết bị đã đạt giới hạn 10 thiết bị. Vui lòng thu hồi thiết bị cũ.')
              } else if (caught.code === 'DEVICE_REVOKED' || caught.status === 403) {
                setRealtimeError('Thiết bị này đã bị thu hồi. Vui lòng đăng nhập lại để đăng ký thiết bị mới.')
              } else if (caught.status === 429 || caught.code === 'RATE_LIMITED') {
                setRealtimeError('Tạm thời không thể nhận thông báo realtime. Ứng dụng sẽ thử lại theo chu kỳ.')
              } else {
                setRealtimeError(errorMessage(caught))
              }
            } else {
              setRealtimeError('Không thể kết nối thông báo realtime. Danh sách vẫn tự làm mới theo chu kỳ.')
            }
          },
        })
        if (AppState.currentState === 'active') await realtime.connect()
      } catch (caught) {
        if (!isCurrentOwner()) return
        if (caught instanceof ApiError && caught.code === 'DEVICE_LIMIT_REACHED') {
          setRealtimeError('Thiết bị đã đạt giới hạn 10 thiết bị. Vui lòng thu hồi thiết bị cũ.')
        } else if (caught instanceof ApiError && caught.code === 'DEVICE_REVOKED') {
          setRealtimeError('Thiết bị này đã bị thu hồi. Vui lòng đăng nhập lại để đăng ký thiết bị mới.')
        } else {
          setRealtimeError('Không thể thiết lập thông báo realtime. Danh sách vẫn tự làm mới theo chu kỳ.')
        }
      }
    })()
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (isCurrentOwner()) refreshWallet()
        if (realtime) void realtime.connect()
      } else {
        realtime?.disconnect()
      }
    })
    return () => {
      active = false
      kycRefresh.dispose()
      clearTimeout(resetErrorTimer)
      appStateSubscription.remove()
      realtime?.disconnect()
    }
  }, [ownerId, refreshNotifications])

  if (auth.loading) {
    return (
      <Screen scrollable={false} avoidKeyboard={false} contentContainerStyle={styles.centered}>
        <ActivityIndicator color={colors.primary} size="large" />
        <Text style={styles.muted}>Đang khôi phục phiên đăng nhập...</Text>
        {__DEV__ && onPreview ? <Button label="Xem bản mẫu mobile" variant="secondary" onPress={onPreview} /> : null}
      </Screen>
    )
  }

  if (auth.session) {
    const role = (auth.session.user as { role?: string }).role
    if (role === 'ADMIN') {
      return (
        <AdminNavigator
          key={auth.session.user.id}
          userId={auth.session.user.id}
          firstName={auth.session.user.firstName}
          signingOut={auth.signingOut}
          onSignOut={() => void auth.signOut()}
        />
      )
    }
    const statusMessage = realtimeError || notifications.errorMessage ||
      (notifications.unreadCount === null ? '' : `Thông báo chưa đọc: ${notifications.unreadCount}`)
    const sessionUser = auth.session.user as { id: string; firstName?: string; lastName?: string; phone?: string | null }
    return (
      <AuthenticatedNavigator
        key={auth.session.user.id}
        userId={auth.session.user.id}
        firstName={sessionUser.firstName}
        lastName={sessionUser.lastName}
        phone={sessionUser.phone ?? undefined}
        signingOut={auth.signingOut}
        statusMessage={statusMessage}
        notificationRevision={notificationRevision}
        onNotificationsRead={() => void refreshNotifications()}
        onSignOut={() => void auth.signOut()}
      />
    )
  }

  if (authScreen === 'signup') {
    return (
      <RegisterScreen
        onSubmit={auth.signUp}
        formatError={errorMessage}
        onBack={(registeredUsername) => {
          if (registeredUsername) setUsername(registeredUsername)
          auth.clearError()
          setAuthScreen('signin')
        }}
      />
    )
  }

  return (
    <SignInScreen
      username={username}
      onUsernameChange={setUsername}
      errorMessage={auth.errorMessage}
      submitting={auth.submitting}
      retryRestore={auth.retryRestore}
      onSignIn={(password) => auth.signIn(username, password)}
      onRetryRestore={auth.retrySession}
      onPreview={onPreview}
      onRegister={() => {
        auth.clearError()
        setAuthScreen('signup')
      }}
    />
  )
}

const styles = StyleSheet.create({
  centered: { alignItems: 'center', justifyContent: 'center' },
  muted: { ...typography.label, color: colors.textMuted, textAlign: 'center' },
})
