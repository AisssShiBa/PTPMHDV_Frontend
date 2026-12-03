import { useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { ApiError } from '@finvault/api-client'
import { AlertCircle, CheckCircle2 } from 'lucide-react-native'
import { Button } from '../../components/Button'
import { TextField } from '../../components/TextField'
import { colors, radii, spacing, typography } from '../../theme/tokens'
import {
  mapProfileIdentity,
  profileToFormValues,
  validateProfileValues,
  type ProfileFieldErrors
} from './profile.schema'
import type { ProfileApiPort, ProfileFormValues, UserProfile } from './types'

interface ProfileFormProps {
  api: Pick<ProfileApiPort, 'updateProfile'>
  profile: UserProfile
  onSaved: (updated: UserProfile) => void
}

function resolveProfileError(error: unknown): string {
  if (error instanceof ApiError) return error.message
  return 'Không thể cập nhật hồ sơ. Vui lòng thử lại.'
}

export function ProfileForm({ api, profile, onSaved }: ProfileFormProps) {
  const [values, setValues] = useState<ProfileFormValues>(() => profileToFormValues(profile))
  const [errors, setErrors] = useState<ProfileFieldErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const busyRef = useRef(false)
  const ownerAuthIdRef = useRef(profile.authUserId)

  useEffect(() => {
    ownerAuthIdRef.current = profile.authUserId
  }, [profile.authUserId])

  const identity = mapProfileIdentity(profile)

  const handleSave = async () => {
    if (busyRef.current) return
    setStatusMessage('')
    const validation = validateProfileValues(profile, values)
    if (!validation.ok) {
      setErrors(validation.errors)
      return
    }
    if (Object.keys(validation.payload).length === 0) {
      setErrors({})
      setStatusMessage('Không có thông tin thay đổi.')
      return
    }

    busyRef.current = true
    setSubmitting(true)
    setErrors({})
    const targetAuthId = profile.authUserId
    try {
      const updated = await api.updateProfile(targetAuthId, validation.payload)
      if (ownerAuthIdRef.current !== targetAuthId) return
      setValues(profileToFormValues(updated))
      onSaved(updated)
      setStatusMessage('Đã lưu hồ sơ thành công.')
    } catch (error) {
      if (ownerAuthIdRef.current !== targetAuthId) return
      setErrors({ form: resolveProfileError(error) })
    } finally {
      busyRef.current = false
      setSubmitting(false)
    }
  }

  return (
    <View style={styles.section}>
      <View style={styles.headerBlock}>
        <Text style={styles.heading}>Thông tin cá nhân</Text>
        <View style={styles.metaBox}>
          <Text style={styles.meta} numberOfLines={1}>
            Mã tài khoản (Auth ID): {identity.authUserId}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            Mã hồ sơ (Profile ID): {identity.profileId}
          </Text>
        </View>
      </View>

      <TextField
        label="Email đăng nhập"
        editable={false}
        disabled
        value={profile.email}
      />

      <TextField
        label="Họ và tên"
        editable={!submitting}
        error={errors.fullName}
        placeholder="Chưa cập nhật"
        value={values.fullName}
        onChangeText={(text) => setValues((prev) => ({ ...prev, fullName: text }))}
      />

      <TextField
        label="Số điện thoại"
        editable={!submitting}
        error={errors.phone}
        keyboardType="phone-pad"
        placeholder="Chưa cập nhật"
        value={values.phone}
        onChangeText={(text) => setValues((prev) => ({ ...prev, phone: text }))}
      />

      <TextField
        label="Địa chỉ"
        editable={!submitting}
        error={errors.address}
        placeholder="Chưa cập nhật"
        value={values.address}
        onChangeText={(text) => setValues((prev) => ({ ...prev, address: text }))}
      />

      {errors.form ? (
        <View style={styles.errorBanner}>
          <AlertCircle size={18} color={colors.error} />
          <Text style={styles.errorText}>{errors.form}</Text>
        </View>
      ) : null}

      {statusMessage ? (
        <View style={styles.successBanner}>
          <CheckCircle2 size={18} color={colors.success} />
          <Text style={styles.successText}>{statusMessage}</Text>
        </View>
      ) : null}

      <Button
        label="Lưu hồ sơ"
        loading={submitting}
        loadingLabel="Đang lưu..."
        onPress={() => void handleSave()}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  section: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
    padding: spacing.lg
  },
  headerBlock: {
    gap: spacing.xs
  },
  heading: {
    ...typography.sectionTitle,
    color: colors.text
  },
  metaBox: {
    backgroundColor: colors.background,
    borderRadius: radii.small,
    padding: spacing.sm,
    gap: 2
  },
  meta: {
    ...typography.caption,
    color: colors.textMuted
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.errorBackground,
    borderRadius: radii.control,
    padding: spacing.md
  },
  errorText: {
    ...typography.label,
    color: colors.error,
    flex: 1
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.successBackground,
    borderRadius: radii.control,
    padding: spacing.md
  },
  successText: {
    ...typography.label,
    color: colors.success,
    flex: 1
  }
})
