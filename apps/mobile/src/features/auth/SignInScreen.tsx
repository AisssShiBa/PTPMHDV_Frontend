import { useRef, useState, type ComponentRef } from 'react'
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { LockKeyhole } from 'lucide-react-native'
import { Button } from '../../components/Button'
import { Screen } from '../../components/Screen'
import { ScreenHeader } from '../../components/ScreenHeader'
import { TextField } from '../../components/TextField'
import { errorMessage as describeError } from '../../lib/errors'
import { colors, radii, sizes, spacing, typography } from '../../theme/tokens'
import { authApi } from './auth.api'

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
  const [forgotOpen, setForgotOpen] = useState(false)
  const [forgotStep, setForgotStep] = useState<'request' | 'reset'>('request')
  const [forgotEmail, setForgotEmail] = useState('')
  const [resetCode, setResetCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [forgotBusy, setForgotBusy] = useState(false)
  const [forgotError, setForgotError] = useState('')
  const [forgotNotice, setForgotNotice] = useState('')
  const passwordInputRef = useRef<ComponentRef<typeof TextField>>(null)

  const canOpenForgot = username.trim().length > 0 && !submitting

  const closeForgotModal = () => {
    setForgotOpen(false)
    setForgotStep('request')
    setForgotEmail('')
    setResetCode('')
    setNewPassword('')
    setConfirmNewPassword('')
    setForgotError('')
    setForgotNotice('')
  }

  const handleSendResetCode = async () => {
    if (forgotBusy) return
    const trimmed = forgotEmail.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setForgotError('Vui lòng nhập địa chỉ email hợp lệ.')
      return
    }
    setForgotError('')
    setForgotNotice('')
    setForgotBusy(true)
    try {
      await authApi.forgotPassword(trimmed)
      setForgotEmail(trimmed)
      setResetCode('')
      setForgotStep('reset')
      setForgotNotice('Nếu email đã đăng ký, mã xác nhận 6 ký tự (chữ và số) đã được gửi.')
    } catch (error) {
      setForgotError(describeError(error))
    } finally {
      setForgotBusy(false)
    }
  }

  const handleResetPassword = async () => {
    if (forgotBusy) return
    const code = resetCode.trim().toUpperCase()
    if (!/^[A-Za-z0-9]{6}$/.test(code)) {
      setForgotError('Mã xác nhận phải gồm đúng 6 ký tự chữ và số.')
      return
    }
    if (newPassword.length < 6) {
      setForgotError('Mật khẩu mới phải có ít nhất 6 ký tự.')
      return
    }
    if (newPassword !== confirmNewPassword) {
      setForgotError('Mật khẩu xác nhận không trùng khớp.')
      return
    }
    setForgotError('')
    setForgotNotice('')
    setForgotBusy(true)
    try {
      await authApi.resetPassword({
        email: forgotEmail,
        code,
        newPassword,
        confirmNewPassword,
      })
      closeForgotModal()
      setForgotNotice('Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.')
    } catch (error) {
      setForgotError(describeError(error))
    } finally {
      setForgotBusy(false)
    }
  }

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

          {forgotNotice && !forgotOpen ? (
            <View style={styles.successBanner}>
              <Text accessibilityLiveRegion="polite" style={styles.successText}>
                {forgotNotice}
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
          <View style={styles.forgotRow}>
            {!canOpenForgot && !submitting ? (
              <Text style={styles.forgotHint}>Nhập SĐT hoặc tên đăng nhập để dùng Quên mật khẩu</Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Quên mật khẩu"
              accessibilityState={{ disabled: !canOpenForgot }}
              disabled={!canOpenForgot}
              onPress={() => {
                setForgotError('')
                setForgotNotice('')
                setForgotStep('request')
                setForgotOpen(true)
              }}
              style={styles.forgotLink}
              testID="signin-forgot-password"
            >
              <Text style={[styles.forgotText, !canOpenForgot && styles.forgotDisabled]}>
                Quên mật khẩu?
              </Text>
            </Pressable>
          </View>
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

      <Modal
        visible={forgotOpen}
        animationType="slide"
        onRequestClose={() => { if (!forgotBusy) closeForgotModal() }}
      >
        <Screen
          header={
            <ScreenHeader
              title={forgotStep === 'request' ? 'Quên mật khẩu' : 'Đặt lại mật khẩu'}
              onBack={() => { if (!forgotBusy) closeForgotModal() }}
              badge={false}
            />
          }
        >
          <View style={styles.form}>
            {forgotError ? (
              <View style={styles.errorBanner}>
                <Text accessibilityRole="alert" style={styles.error}>{forgotError}</Text>
              </View>
            ) : null}
            {forgotNotice ? (
              <View style={styles.successBanner}>
                <Text style={styles.successText}>{forgotNotice}</Text>
              </View>
            ) : null}

            {forgotStep === 'request' ? (
              <>
                <Text style={styles.subtitle}>
                  Nhập địa chỉ email đã đăng ký để nhận mã xác nhận gồm 6 ký tự (chữ và số).
                </Text>
                <TextField
                  label="Địa chỉ email"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  placeholder="Ví dụ: tenban@gmail.com"
                  value={forgotEmail}
                  onChangeText={setForgotEmail}
                  disabled={forgotBusy}
                  testID="forgot-email-input"
                />
                <Button
                  label="Gửi mã xác nhận"
                  loading={forgotBusy}
                  loadingLabel="Đang gửi mã…"
                  onPress={() => void handleSendResetCode()}
                  testID="forgot-send-code"
                />
              </>
            ) : (
              <>
                <Text style={styles.subtitle}>
                  Nhập mã 6 ký tự đã gửi tới {forgotEmail} và đặt mật khẩu mới.
                </Text>
                <TextField
                  label="Mã xác nhận (6 ký tự chữ & số)"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={6}
                  placeholder="Ví dụ: A7K9M2"
                  value={resetCode}
                  onChangeText={(val) =>
                    setResetCode(val.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6))
                  }
                  disabled={forgotBusy}
                  testID="forgot-code-input"
                />
                <TextField
                  label="Mật khẩu mới"
                  placeholder="Ít nhất 6 ký tự"
                  password
                  value={newPassword}
                  onChangeText={setNewPassword}
                  disabled={forgotBusy}
                  testID="forgot-new-password"
                />
                <TextField
                  label="Xác nhận mật khẩu mới"
                  placeholder="Nhập lại mật khẩu mới"
                  password
                  value={confirmNewPassword}
                  onChangeText={setConfirmNewPassword}
                  disabled={forgotBusy}
                  testID="forgot-confirm-password"
                />
                <Button
                  label="Đặt lại mật khẩu"
                  loading={forgotBusy}
                  loadingLabel="Đang cập nhật…"
                  onPress={() => void handleResetPassword()}
                  testID="forgot-submit-reset"
                />
                <Button
                  label="Gửi lại mã"
                  variant="secondary"
                  disabled={forgotBusy}
                  onPress={() => void handleSendResetCode()}
                />
                <Button
                  label="Đổi email"
                  variant="secondary"
                  disabled={forgotBusy}
                  onPress={() => {
                    setForgotStep('request')
                    setForgotError('')
                  }}
                />
              </>
            )}
          </View>
        </Screen>
      </Modal>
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
  successBanner: {
    backgroundColor: colors.successBackground,
    borderRadius: radii.control,
    padding: spacing.md,
  },
  successText: {
    ...typography.label,
    color: colors.primary,
  },
  forgotRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.xs,
    marginTop: -spacing.sm,
  },
  forgotHint: {
    ...typography.caption,
    color: colors.textMuted,
    flex: 1,
    fontSize: 11,
  },
  forgotLink: {
    justifyContent: 'center',
    minHeight: 32,
    paddingHorizontal: spacing.xs,
  },
  forgotText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  forgotDisabled: {
    color: colors.disabledText,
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
