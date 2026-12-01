import { useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { ApiError } from '@finvault/api-client'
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
      <Text style={styles.heading}>Thông tin cá nhân</Text>
      <Text style={styles.meta}>Mã tài khoản (Auth ID): {identity.authUserId}</Text>
      <Text style={styles.meta}>Mã hồ sơ (Profile ID): {identity.profileId}</Text>

      <View style={styles.field}>
        <Text style={styles.label}>Email đăng nhập</Text>
        <TextInput
          editable={false}
          style={[styles.input, styles.readOnly]}
          value={profile.email}
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Họ và tên</Text>
        <TextInput
          editable={!submitting}
          onChangeText={(text) => setValues((prev) => ({ ...prev, fullName: text }))}
          placeholder="Chưa cập nhật"
          style={styles.input}
          value={values.fullName}
        />
        {errors.fullName ? <Text style={styles.error}>{errors.fullName}</Text> : null}
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Số điện thoại</Text>
        <TextInput
          editable={!submitting}
          keyboardType="phone-pad"
          onChangeText={(text) => setValues((prev) => ({ ...prev, phone: text }))}
          placeholder="Chưa cập nhật"
          style={styles.input}
          value={values.phone}
        />
        {errors.phone ? <Text style={styles.error}>{errors.phone}</Text> : null}
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Địa chỉ</Text>
        <TextInput
          editable={!submitting}
          onChangeText={(text) => setValues((prev) => ({ ...prev, address: text }))}
          placeholder="Chưa cập nhật"
          style={styles.input}
          value={values.address}
        />
        {errors.address ? <Text style={styles.error}>{errors.address}</Text> : null}
      </View>

      {errors.form ? <Text style={styles.error}>{errors.form}</Text> : null}
      {statusMessage ? <Text style={styles.success}>{statusMessage}</Text> : null}

      <TouchableOpacity
        disabled={submitting}
        onPress={() => void handleSave()}
        style={[styles.button, submitting && styles.disabled]}
      >
        <Text style={styles.buttonText}>{submitting ? 'Đang lưu...' : 'Lưu thông tin'}</Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  section: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    gap: 12,
    padding: 16
  },
  heading: {
    color: '#0f172a',
    fontSize: 18,
    fontWeight: '700'
  },
  meta: {
    color: '#64748b',
    fontSize: 12
  },
  field: {
    gap: 6
  },
  label: {
    color: '#334155',
    fontSize: 14,
    fontWeight: '600'
  },
  input: {
    borderColor: '#cbd5e1',
    borderRadius: 8,
    borderWidth: 1,
    color: '#0f172a',
    fontSize: 15,
    padding: 10
  },
  readOnly: {
    backgroundColor: '#f1f5f9',
    color: '#64748b'
  },
  error: {
    color: '#b42318',
    fontSize: 13
  },
  success: {
    color: '#15803d',
    fontSize: 13
  },
  button: {
    alignItems: 'center',
    backgroundColor: '#1456c0',
    borderRadius: 8,
    paddingVertical: 12
  },
  disabled: {
    opacity: 0.55
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600'
  }
})
