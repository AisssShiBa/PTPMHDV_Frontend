import { useEffect, useRef, useState } from 'react'
import { ApiError } from '@finvault/api-client'
import { BackHandler, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native'
import { Button } from '../../components/Button'
import { Screen } from '../../components/Screen'
import { TextField } from '../../components/TextField'
import { colors, radii, sizes, spacing, typography } from '../../theme/tokens'
import {
  emptyRegistrationValues,
  passwordStrength,
  registrationPayload,
  validateRegistration,
  type RegistrationPayload,
  type RegistrationValues,
} from './registration'

type RegisterScreenProps = {
  onSubmit: (payload: RegistrationPayload) => Promise<void>
  onBack: (username?: string) => void
  formatError: (error: unknown) => string
}

export function RegisterScreen({ onSubmit, onBack, formatError }: RegisterScreenProps) {
  const [values, setValues] = useState({ ...emptyRegistrationValues })
  const [attempted, setAttempted] = useState(false)
  const [pending, setPending] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [registeredUsername, setRegisteredUsername] = useState<string | null>(null)
  const pendingRef = useRef(false)
  const activeRef = useRef(true)
  const errors = attempted ? validateRegistration(values) : {}

  useEffect(() => {
    activeRef.current = true
    return () => { activeRef.current = false }
  }, [])

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!pendingRef.current) onBack(registeredUsername ?? undefined)
      return true
    })
    return () => subscription.remove()
  }, [onBack, registeredUsername])

  const update = (field: keyof RegistrationValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }))
    setErrorMessage('')
  }

  const submit = async () => {
    if (pendingRef.current) return
    setAttempted(true)
    setErrorMessage('')
    if (Object.keys(validateRegistration(values)).length) return

    pendingRef.current = true
    setPending(true)
    Keyboard.dismiss()
    const payload = registrationPayload(values)
    try {
      await onSubmit(payload)
      if (activeRef.current) {
        setValues({ ...emptyRegistrationValues })
        setAttempted(false)
        setRegisteredUsername(payload.username)
      }
    } catch (error) {
      if (activeRef.current) {
        if (error instanceof ApiError && error.code === 'DUPLICATE_RESOURCE') {
          setErrorMessage(
            error.message?.trim() ||
              'Số điện thoại, Gmail hoặc tên đăng nhập đã được sử dụng. Vui lòng kiểm tra lại hoặc đăng nhập.'
          )
        } else if (error instanceof ApiError && (error.isTimeout || error.isNetwork)) {
          setErrorMessage('Chưa xác nhận được kết quả đăng ký. Kiểm tra kết nối và thử đăng nhập nếu yêu cầu trước đó có thể đã được xử lý.')
        } else {
          setErrorMessage(formatError(error))
        }
      }
    } finally {
      pendingRef.current = false
      if (activeRef.current) setPending(false)
    }
  }

  return (
    <Screen contentContainerStyle={styles.content} testID="register-screen">
      <View style={styles.main}>
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quay lại đăng nhập"
            accessibilityState={{ disabled: pending }}
            disabled={pending}
            onPress={() => onBack(registeredUsername ?? undefined)}
            style={({ pressed }) => [styles.backButton, pressed && styles.backPressed]}
          >
            <Text style={[styles.backText, pending && styles.disabledText]}>Quay lại</Text>
          </Pressable>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Đồ án mô phỏng</Text>
          </View>
        </View>

        {registeredUsername !== null ? (
          <View style={styles.success}>
            <Text accessibilityRole="header" style={styles.title}>Đăng ký thành công!</Text>
            <Text accessibilityLiveRegion="polite" style={styles.body}>
              Tài khoản {registeredUsername} đã được tạo. Đăng nhập để tiếp tục sử dụng FinVault.
            </Text>
            <Button
              label="Đến màn đăng nhập"
              onPress={() => onBack(registeredUsername)}
              testID="register-success-login"
            />
          </View>
        ) : (
          <View style={styles.form}>
            <View style={styles.heading}>
              <Text accessibilityRole="header" style={styles.title}>Tạo tài khoản</Text>
              <Text style={styles.body}>Bắt đầu trải nghiệm FinVault</Text>
            </View>
            {errorMessage ? (
              <View style={styles.errorBanner}>
                <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.errorText}>
                  {errorMessage}
                </Text>
              </View>
            ) : null}
            <TextField
              label="Họ và tên đệm"
              value={values.lastName}
              onChangeText={(value) => update('lastName', value)}
              autoCapitalize="words"
              autoComplete="family-name"
              textContentType="familyName"
              maxLength={50}
              placeholder="Ví dụ: Nguyễn Văn"
              disabled={pending}
              error={errors.lastName}
              testID="register-last-name"
            />
            <TextField
              label="Tên"
              value={values.firstName}
              onChangeText={(value) => update('firstName', value)}
              autoCapitalize="words"
              autoComplete="given-name"
              textContentType="givenName"
              maxLength={50}
              placeholder="Ví dụ: An"
              disabled={pending}
              error={errors.firstName}
              testID="register-first-name"
            />
            <TextField
              label="Số điện thoại"
              value={values.phone}
              onChangeText={(value) => update('phone', value)}
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              maxLength={10}
              hint="Số điện thoại đăng ký sẽ được dùng làm số tài khoản (STK) mặc định."
              placeholder="Ví dụ: 0912345678"
              disabled={pending}
              error={errors.phone}
              testID="register-phone"
            />
            <TextField
              label="Địa chỉ Gmail"
              value={values.email}
              onChangeText={(value) => update('email', value)}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
              textContentType="emailAddress"
              hint="Chỉ chấp nhận địa chỉ @gmail.com để nhận thông báo và hóa đơn."
              placeholder="Ví dụ: an.nguyen@gmail.com"
              disabled={pending}
              error={errors.email}
              testID="register-email"
            />
            <TextField
              label="Tên đăng nhập"
              value={values.username}
              onChangeText={(value) => update('username', value)}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username-new"
              textContentType="username"
              maxLength={50}
              hint="Từ 3 đến 50 ký tự."
              placeholder="Ví dụ: annguyen"
              disabled={pending}
              error={errors.username}
              testID="register-username"
            />
            <TextField
              label="Mật khẩu"
              value={values.password}
              onChangeText={(value) => update('password', value)}
              autoComplete="new-password"
              textContentType="newPassword"
              maxLength={128}
              hint="Tối thiểu 6 ký tự bảo mật."
              placeholder="Nhập ít nhất 6 ký tự bảo mật"
              password
              disabled={pending}
              error={errors.password}
              testID="register-password"
            />
            {values.password ? (() => {
              const strength = passwordStrength(values.password)
              const activeColor =
                strength.score === 1
                  ? colors.error
                  : strength.score === 2
                    ? colors.warning
                    : colors.primary
              return (
                <View style={styles.strengthWrap}>
                  <View style={styles.strengthBars}>
                    {[1, 2, 3, 4].map((step) => (
                      <View
                        key={step}
                        style={[
                          styles.strengthBar,
                          { backgroundColor: step <= strength.score ? activeColor : colors.border },
                        ]}
                      />
                    ))}
                  </View>
                  <View style={styles.strengthMeta}>
                    <Text style={styles.strengthLabel}>Độ mạnh: {strength.label}</Text>
                    <Text style={styles.strengthHint}>Tối thiểu 6 ký tự</Text>
                  </View>
                </View>
              )
            })() : null}
            <TextField
              label="Nhập lại mật khẩu"
              value={values.confirmPassword}
              onChangeText={(value) => update('confirmPassword', value)}
              autoComplete="new-password"
              textContentType="newPassword"
              maxLength={128}
              placeholder="Nhập lại mật khẩu vừa đặt"
              password
              disabled={pending}
              error={errors.confirmPassword}
              returnKeyType="go"
              onSubmitEditing={() => void submit()}
              testID="register-confirm-password"
            />
            <Button
              label="Tạo tài khoản"
              loading={pending}
              loadingLabel="Đang tạo tài khoản…"
              onPress={() => void submit()}
              testID="register-submit"
            />
            <View style={styles.loginRow}>
              <Text style={styles.body}>Đã có tài khoản?</Text>
              <Pressable
                accessibilityRole="link"
                accessibilityState={{ disabled: pending }}
                disabled={pending}
                onPress={() => onBack()}
                style={styles.backButton}
              >
                <Text style={[styles.backText, pending && styles.disabledText]}>Đăng nhập</Text>
              </Pressable>
            </View>
          </View>
        )}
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
  content: { alignItems: 'center', gap: spacing.xxl },
  main: { gap: spacing.xl, maxWidth: 440, width: '100%' },
  topBar: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'space-between' },
  backButton: { justifyContent: 'center', minHeight: sizes.minimumTouchTarget, minWidth: sizes.minimumTouchTarget, paddingHorizontal: spacing.sm, borderRadius: radii.small },
  backPressed: { backgroundColor: colors.primarySoft },
  backText: { ...typography.label, color: colors.primary },
  disabledText: { color: colors.disabledText },
  badge: { backgroundColor: colors.primarySoft, borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  badgeText: { ...typography.caption, color: colors.primary },
  form: { gap: spacing.lg },
  heading: { gap: spacing.sm },
  title: { ...typography.screenTitle, color: colors.text },
  body: { ...typography.label, color: colors.textMuted },
  errorBanner: { backgroundColor: colors.errorBackground, borderRadius: radii.control, padding: spacing.md },
  errorText: { ...typography.label, color: colors.error },
  success: { backgroundColor: colors.successBackground, borderRadius: radii.card, gap: spacing.lg, padding: spacing.lg },
  strengthWrap: { gap: spacing.xs, marginTop: -spacing.sm },
  strengthBars: { flexDirection: 'row', gap: spacing.xs },
  strengthBar: { borderRadius: radii.pill, flex: 1, height: 6 },
  strengthMeta: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  strengthLabel: { ...typography.caption, color: colors.text, fontWeight: '600' },
  strengthHint: { ...typography.caption, color: colors.textMuted },
  loginRow: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, justifyContent: 'center' },
  footer: { borderTopColor: colors.border, borderTopWidth: 1, marginTop: 'auto', maxWidth: 440, paddingTop: spacing.md, width: '100%' },
  footerText: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
})
