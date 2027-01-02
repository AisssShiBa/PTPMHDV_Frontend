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

import { authApi, type SignUpResponse } from './auth.api'

type RegisterScreenProps = {
  onSubmit: (payload: RegistrationPayload) => Promise<SignUpResponse | void>
  onBack: (username?: string) => void
  formatError: (error: unknown) => string
}

const DUPLICATE_FIELD_MESSAGES: Partial<Record<keyof RegistrationValues, string>> = {
  phone: 'Số điện thoại này đã được đăng ký.',
  email: 'Địa chỉ Gmail này đã được đăng ký.',
  username: 'Tên đăng nhập này đã được sử dụng.',
}

function extractServerFieldErrors(error: unknown): Partial<Record<keyof RegistrationValues, string>> {
  const result: Partial<Record<keyof RegistrationValues, string>> = {}
  if (!(error instanceof ApiError)) return result

  const details = error.details as { fields?: Record<string, string>; field?: string } | undefined
  if (details?.fields && typeof details.fields === 'object') {
    for (const [k, msg] of Object.entries(details.fields)) {
      if (k in emptyRegistrationValues && typeof msg === 'string' && msg.trim()) {
        result[k as keyof RegistrationValues] = msg
      }
    }
  }
  if (details?.field && details.field in emptyRegistrationValues) {
    const key = details.field as keyof RegistrationValues
    result[key] = DUPLICATE_FIELD_MESSAGES[key] || 'Thông tin này chưa hợp lệ.'
  }

  if (Object.keys(result).length === 0) {
    const rawMsg = error.message || ''
    if (/số điện thoại|\bphone\b/i.test(rawMsg)) result.phone = DUPLICATE_FIELD_MESSAGES.phone
    else if (/gmail|\bemail\b/i.test(rawMsg)) result.email = DUPLICATE_FIELD_MESSAGES.email
    else if (/tên đăng nhập|\busername\b/i.test(rawMsg)) result.username = DUPLICATE_FIELD_MESSAGES.username
  }
  return result
}

export function RegisterScreen({ onSubmit, onBack, formatError }: RegisterScreenProps) {
  const [values, setValues] = useState({ ...emptyRegistrationValues })
  const [attempted, setAttempted] = useState(false)
  const [pending, setPending] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [serverErrors, setServerErrors] = useState<Partial<Record<keyof RegistrationValues, string>>>({})
  const [pendingEmail, setPendingEmail] = useState<string | null>(null)
  const [lastPayload, setLastPayload] = useState<RegistrationPayload | null>(null)
  const [otpCode, setOtpCode] = useState('')
  const [otpError, setOtpError] = useState('')
  const [verifyingOtp, setVerifyingOtp] = useState(false)
  const [registeredUsername, setRegisteredUsername] = useState<string | null>(null)
  const pendingRef = useRef(false)
  const verifyingRef = useRef(false)
  const activeRef = useRef(true)
  const clientErrors = attempted ? validateRegistration(values) : {}
  const errors = { ...clientErrors, ...serverErrors }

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
    setServerErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
  }

  const sendPayload = async (payload: RegistrationPayload) => {
    if (pendingRef.current) return
    pendingRef.current = true
    setPending(true)
    Keyboard.dismiss()
    try {
      const result = await onSubmit(payload)
      if (activeRef.current) {
        if (result && result.pendingVerification) {
          setPendingEmail(result.email || payload.email)
          setLastPayload(payload)
          setOtpCode('')
          setOtpError('')
          setErrorMessage('')
        } else {
          setValues({ ...emptyRegistrationValues })
          setAttempted(false)
          setRegisteredUsername(payload.username)
        }
      }
    } catch (error) {
      if (activeRef.current) {
        const mapped = extractServerFieldErrors(error)
        if (Object.keys(mapped).length > 0) setServerErrors(mapped)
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

  const submitOtp = async () => {
    if (verifyingRef.current || !pendingEmail) return
    const normalizedCode = otpCode.trim().toUpperCase()
    if (!/^[A-Za-z0-9]{6}$/.test(normalizedCode)) {
      setOtpError('Mã OTP phải gồm đúng 6 ký tự chữ và số.')
      return
    }
    verifyingRef.current = true
    setVerifyingOtp(true)
    setOtpError('')
    Keyboard.dismiss()
    try {
      await authApi.verifySignUpEmail({ email: pendingEmail, code: normalizedCode })
      if (activeRef.current) {
        const doneUsername = lastPayload?.username ?? ''
        setValues({ ...emptyRegistrationValues })
        setAttempted(false)
        setPendingEmail(null)
        setLastPayload(null)
        setOtpCode('')
        setRegisteredUsername(doneUsername)
      }
    } catch (error) {
      if (activeRef.current) {
        setOtpError(formatError(error))
      }
    } finally {
      verifyingRef.current = false
      if (activeRef.current) setVerifyingOtp(false)
    }
  }

  const submit = async () => {
    if (pendingRef.current) return
    setAttempted(true)
    setErrorMessage('')
    setServerErrors({})
    if (Object.keys(validateRegistration(values)).length) return
    await sendPayload(registrationPayload(values))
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

        {pendingEmail !== null ? (
          <View style={styles.form}>
            <View style={styles.heading}>
              <Text accessibilityRole="header" style={styles.title}>Nhập mã OTP từ Gmail</Text>
              <Text accessibilityLiveRegion="polite" style={styles.body}>
                Chúng tôi đã gửi mã OTP gồm 6 ký tự (chữ và số) tới {pendingEmail}. Nhập mã bên dưới để hoàn tất tạo tài khoản.
              </Text>
            </View>
            {otpError ? (
              <View style={styles.errorBanner}>
                <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.errorText}>
                  {otpError}
                </Text>
              </View>
            ) : null}
            <TextField
              label="Mã OTP (6 ký tự chữ & số)"
              value={otpCode}
              onChangeText={(value) => {
                setOtpCode(value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6))
                if (otpError) setOtpError('')
              }}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={6}
              placeholder="Ví dụ: A7K9M2"
              disabled={verifyingOtp || pending}
              error={otpError || undefined}
              returnKeyType="go"
              onSubmitEditing={() => void submitOtp()}
              testID="register-otp-input"
            />
            <Button
              label="Xác nhận & Tạo tài khoản"
              loading={verifyingOtp}
              loadingLabel="Đang xác nhận…"
              disabled={pending}
              onPress={() => void submitOtp()}
              testID="register-otp-submit"
            />
            {lastPayload ? (
              <Button
                label="Gửi lại mã OTP"
                variant="secondary"
                loading={pending}
                loadingLabel="Đang gửi lại…"
                disabled={verifyingOtp}
                onPress={() => void sendPayload(lastPayload)}
              />
            ) : null}
            <Button
              label="Quay lại chỉnh sửa thông tin"
              variant="secondary"
              disabled={pending || verifyingOtp}
              onPress={() => {
                setPendingEmail(null)
                setOtpCode('')
                setOtpError('')
              }}
            />
          </View>
        ) : registeredUsername !== null ? (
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
