import { useRef, useState, type ComponentRef } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { LockKeyhole } from 'lucide-react-native'
import { Button } from '../../components/Button'
import { Screen } from '../../components/Screen'
import { TextField } from '../../components/TextField'
import { colors, radii, sizes, spacing, typography } from '../../theme/tokens'

type SignInScreenProps = {
  username: string
  onUsernameChange: (value: string) => void
  errorMessage: string
  submitting: boolean
  retryRestore: boolean
  onSignIn: (password: string) => Promise<boolean>
  onRetryRestore: () => void
  onRegister: () => void
  onPreview?: () => void
}

export function SignInScreen({
  username, onUsernameChange, errorMessage, submitting, retryRestore,
  onSignIn, onRetryRestore, onRegister, onPreview,
}: SignInScreenProps) {
  const [password, setPassword] = useState('')
  const passwordInputRef = useRef<ComponentRef<typeof TextField>>(null)

  const submit = async () => {
    if (submitting || !username.trim() || !password) return
    if (await onSignIn(password)) setPassword('')
  }

  return (
    <Screen contentContainerStyle={styles.loginContent}>
      <View style={styles.loginMain}>
        <View style={styles.brand}>
          <View
            style={styles.logo}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <LockKeyhole size={30} color={colors.primaryForeground} strokeWidth={1.7} />
          </View>
          <Text style={styles.brandName}>FinVault</Text>
          <Text style={styles.muted}>Ví điện tử cá nhân</Text>
          <Pressable style={styles.simulationBadge} onLongPress={__DEV__ ? onPreview : undefined}>
            <Text style={styles.simulationText}>Đồ án mô phỏng ví điện tử</Text>
          </Pressable>
        </View>

        <View style={styles.form}>
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={styles.title}>Đăng nhập</Text>
            <Text style={styles.subtitle}>Chào mừng bạn quay lại hệ thống</Text>
          </View>

          {errorMessage ? (
            <View style={styles.errorBanner}>
              <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
                {errorMessage}
              </Text>
            </View>
          ) : null}

          <TextField
            label="Số điện thoại hoặc Tên đăng nhập"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
            maxLength={50}
            onChangeText={onUsernameChange}
            onSubmitEditing={() => passwordInputRef.current?.focus()}
            placeholder="Ví dụ: 0912345678 hoặc annguyen"
            returnKeyType="next"
            submitBehavior="submit"
            disabled={submitting}
            testID="signin-username"
            value={username}
          />
          <TextField
            ref={passwordInputRef}
            label="Mật khẩu"
            autoComplete="current-password"
            textContentType="password"
            maxLength={128}
            onChangeText={setPassword}
            onSubmitEditing={() => void submit()}
            placeholder="Nhập mật khẩu"
            returnKeyType="go"
            password
            disabled={submitting}
            testID="signin-password"
            value={password}
          />
          <Button
            label="Đăng nhập"
            loading={submitting}
            loadingLabel="Đang đăng nhập…"
            disabled={!username.trim() || !password}
            onPress={() => void submit()}
            testID="signin-submit"
          />
          {retryRestore ? (
            <Button
              label="Thử khôi phục phiên"
              variant="secondary"
              disabled={submitting}
              onPress={onRetryRestore}
            />
          ) : null}
          <View style={styles.registerRow}>
            <Text style={styles.subtitle}>Chưa có tài khoản?</Text>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel="Đăng ký tài khoản"
              accessibilityState={{ disabled: submitting }}
              disabled={submitting}
              onPress={() => {
                setPassword('')
                onRegister()
              }}
              style={styles.registerLink}
            >
              <Text style={styles.registerText}>Đăng ký</Text>
            </Pressable>
          </View>
        </View>
      </View>
      <View style={styles.footer}>
        <Text style={styles.footerText}>
          FinVault là đồ án học tập mô phỏng ví điện tử, không phải dịch vụ tài chính thật.
        </Text>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  title: {
    ...typography.screenTitle,
    color: colors.text,
  },
  error: {
    ...typography.label,
    color: colors.error,
  },
  muted: {
    ...typography.label,
    color: colors.textMuted,
    textAlign: 'center',
  },
  loginContent: {
    alignItems: 'center',
    gap: spacing.xxl,
  },
  loginMain: {
    gap: spacing.xl,
    maxWidth: 440,
    width: '100%',
  },
  brand: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.lg,
  },
  logo: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radii.card,
    justifyContent: 'center',
    height: sizes.minimumTouchTarget + spacing.sm,
    width: sizes.minimumTouchTarget + spacing.sm,
    marginBottom: spacing.sm,
  },
  lockIcon: {
    height: spacing.xxl,
    width: spacing.xxl,
  },
  lockShackle: {
    borderColor: colors.primaryForeground,
    borderRadius: radii.small,
    borderWidth: 2,
    height: spacing.lg + spacing.xs,
    left: spacing.sm,
    position: 'absolute',
    top: 0,
    width: spacing.lg,
  },
  lockBody: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderColor: colors.primaryForeground,
    borderRadius: radii.small / 2,
    borderWidth: 2,
    height: spacing.lg + spacing.xs,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    top: spacing.md,
    width: spacing.xxl,
  },
  lockDot: {
    backgroundColor: colors.primaryForeground,
    borderRadius: radii.pill,
    height: spacing.xs,
    width: spacing.xs,
  },
  brandName: {
    ...typography.amount,
    color: colors.text,
  },
  simulationBadge: {
    backgroundColor: colors.primarySoft,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  simulationText: {
    ...typography.caption,
    color: colors.primary,
    textAlign: 'center',
  },
  form: {
    gap: spacing.lg,
  },
  heading: {
    gap: spacing.xs,
  },
  subtitle: {
    ...typography.label,
    color: colors.textMuted,
  },
  errorBanner: {
    backgroundColor: colors.errorBackground,
    borderRadius: radii.control,
    padding: spacing.md,
  },
  registerRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    justifyContent: 'center',
  },
  registerLink: {
    justifyContent: 'center',
    minHeight: sizes.minimumTouchTarget,
    minWidth: sizes.minimumTouchTarget,
    paddingHorizontal: spacing.xs,
  },
  registerText: {
    ...typography.label,
    color: colors.primary,
  },
  footer: {
    borderTopColor: colors.border,
    borderTopWidth: 1,
    marginTop: 'auto',
    maxWidth: 440,
    paddingTop: spacing.md,
    width: '100%',
  },
  footerText: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
})
