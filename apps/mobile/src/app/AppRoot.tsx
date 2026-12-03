import { useState } from 'react'
import { ActivityIndicator, StyleSheet, Text } from 'react-native'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { RegisterScreen, SignInScreen, useAuthSession } from '../features/auth'
import { errorMessage } from '../lib/errors'
import { colors, typography } from '../theme/tokens'
import { AuthenticatedNavigator, MobilePreviewNavigator } from './MobileNavigator'
import { resolveStartMode } from './navigation'

export function AppRoot() {
  const [mode, setMode] = useState(() => resolveStartMode(__DEV__, process.env.EXPO_PUBLIC_START_MODE))
  if (__DEV__ && mode === 'preview') {
    return <MobilePreviewNavigator onOpenAuth={() => setMode('auth')} />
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
      <AuthenticatedNavigator
        key={auth.session.user.id}
        userId={auth.session.user.id}
        firstName={auth.session.user.firstName}
        signingOut={auth.signingOut}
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
