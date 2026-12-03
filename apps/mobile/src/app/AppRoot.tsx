import { useState } from 'react'
import { ActivityIndicator, StyleSheet, Text } from 'react-native'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { RegisterScreen, SignInScreen, useAuthSession } from '../features/auth'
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
  const [authScreen, setAuthScreen] = useState<'signin' | 'signup'>('signin')
  const [username, setUsername] = useState('')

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
      <MobileNavigator
        onOpenAuth={() => void auth.signOut()}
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
