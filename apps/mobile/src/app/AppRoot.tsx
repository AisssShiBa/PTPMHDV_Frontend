import { useEffect, useState } from 'react'
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native'
import { ApiError } from '@finvault/api-client'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { RegisterScreen, SignInScreen, useAuthSession } from '../features/auth'
import { useNotificationSummary, NotificationRealtime } from '../features/notifications'
import { getOrCreateDeviceId, registerDevice } from '../features/devices/devices.adapter'
import { baseURL } from '../lib/api'
import { errorMessage } from '../lib/errors'
import { colors, radii, spacing, typography } from '../theme/tokens'
import { MobileNavigator } from './MobileNavigator'
import { resolveStartMode } from './navigation'

export function AppRoot() {
  const [mode, setMode] = useState(() => resolveStartMode(__DEV__, process.env.EXPO_PUBLIC_START_MODE))
  if (__DEV__ && mode === 'preview') {
    return <MobileNavigator onOpenAuth={() => setMode('auth')} />
  }
  return <AuthenticatedApp onPreview={__DEV__ ? () => setMode('preview') : undefined} />
}

function AuthenticatedApp({ onPreview }: { onPreview?: () => void }) {
  const auth = useAuthSession()
  const notifications = useNotificationSummary(auth.session?.user.id ?? null)
  const refreshNotifications = notifications.refresh
  const [authScreen, setAuthScreen] = useState<'signin' | 'signup'>('signin')
  const [username, setUsername] = useState('')
  const [realtimeError, setRealtimeError] = useState('')

  useEffect(() => {
    if (!auth.session) return
    let active = true
    let realtime: NotificationRealtime | null = null
    const resetErrorTimer = setTimeout(() => setRealtimeError(''), 0)
    void (async () => {
      try {
        const deviceId = await getOrCreateDeviceId()
        await registerDevice(deviceId)
        if (!active) return
        realtime = new NotificationRealtime({
          baseUrl: baseURL,
          deviceId,
          onNotification: () => {
            void refreshNotifications()
          },
          onError: (caught) => {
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
        if (realtime) void realtime.connect()
      } else {
        realtime?.disconnect()
      }
    })
    return () => {
      active = false
      clearTimeout(resetErrorTimer)
      appStateSubscription.remove()
      realtime?.disconnect()
    }
  }, [auth.session, refreshNotifications])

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
    return (
      <Screen contentContainerStyle={styles.centered}>
        <View style={styles.card}>
          <Text style={styles.title}>Xin chào {auth.session.user.firstName || auth.session.user.id}</Text>
          <Text style={styles.body}>
            Thông báo chưa đọc: {notifications.errorMessage
              ? 'Chưa tải được'
              : notifications.unreadCount ?? 'Đang tải...'}
          </Text>
          {notifications.errorMessage ? (
            <Text style={styles.error}>{notifications.errorMessage}</Text>
          ) : null}
          {realtimeError ? <Text style={styles.error}>{realtimeError}</Text> : null}
          {auth.errorMessage ? <Text style={styles.error}>{auth.errorMessage}</Text> : null}
          <Button
            label="Đăng xuất"
            loading={auth.signingOut}
            loadingLabel="Đang đăng xuất…"
            onPress={() => void auth.signOut()}
          />
          {__DEV__ && onPreview ? <Button label="Xem bản mẫu mobile" variant="secondary" onPress={onPreview} /> : null}
        </View>
      </Screen>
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    gap: spacing.lg,
    maxWidth: 440,
    padding: spacing.xl,
    width: '100%',
  },
  title: { ...typography.screenTitle, color: colors.text },
  body: { ...typography.body, color: colors.text },
  muted: { ...typography.label, color: colors.textMuted, textAlign: 'center' },
  error: { ...typography.label, color: colors.error },
})
