import { useEffect, useRef, useState } from 'react'
import { Image, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { ApiError } from '@finvault/api-client'
import { buildKycFormData, validateKycSubmission, type KycValidationErrors } from './kyc.validation'
import { pickKycImageSafe } from './kycMediaPicker'
import type {
  KycImageAsset,
  KycImageSide,
  KycMediaPickerPort,
  KycStatus,
  KycTier,
  ProfileApiPort,
  UserKycStatus,
  UserProfile
} from './types'

interface KycSectionProps {
  api: Pick<ProfileApiPort, 'submitKyc'>
  picker?: KycMediaPickerPort
  profile: UserProfile
  kycStatus: UserKycStatus
  onSubmitted: (updated: UserProfile) => void
  onReload: () => Promise<boolean>
}

const KYC_STATUS_LABELS: Record<KycStatus, string> = {
  NONE: 'Chưa xác thực',
  PENDING: 'Đang chờ duyệt',
  APPROVED: 'Đã xác thực',
  REJECTED: 'Bị từ chối'
}

const KYC_TIER_LIMITS: Record<KycTier, string> = {
  0: 'Cấp 0 · Tối đa 200.000đ/lần · 500.000đ/ngày · 2.000.000đ/tháng',
  1: 'Cấp 1 · Tối đa 10.000.000đ/lần · 20.000.000đ/ngày · 100.000.000đ/tháng',
  2: 'Cấp 2 · Tối đa 50.000.000đ/lần · 100.000.000đ/ngày · 500.000.000đ/tháng'
}

const DETERMINISTIC_KYC_ERRORS = new Set([
  'INVALID_IMAGE',
  'INVALID_UPLOAD',
  'KYC_DOCUMENT_REQUIRED',
  'KYC_DOCUMENTS_REQUIRED',
  'FILE_TOO_LARGE',
  'VALIDATION_ERROR'
])

export function KycSection({
  api,
  picker,
  profile,
  kycStatus,
  onSubmitted,
  onReload
}: KycSectionProps) {
  const [idNumber, setIdNumber] = useState('')
  const [front, setFront] = useState<KycImageAsset | null>(null)
  const [back, setBack] = useState<KycImageAsset | null>(null)
  const [errors, setErrors] = useState<KycValidationErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [reloading, setReloading] = useState(false)
  const [needsReload, setNeedsReload] = useState(false)
  const [feedback, setFeedback] = useState('')
  const busyRef = useRef(false)
  const mountedRef = useRef(true)
  const ownerAuthIdRef = useRef(profile.authUserId)

  // Clear ephemeral preview/CCCD state when switching accounts or unmounting.
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    ownerAuthIdRef.current = profile.authUserId
  }, [profile.authUserId])

  const effectiveStatus = kycStatus.kycStatus
  const effectiveTier = kycStatus.kycTier
  const canSubmit = effectiveStatus === 'NONE' || effectiveStatus === 'REJECTED'

  const handleSelectImage = async (side: KycImageSide, source: 'library' | 'camera') => {
    if (submitting || needsReload) return
    const result = await pickKycImageSafe(picker, source, side)
    if (!mountedRef.current || ownerAuthIdRef.current !== profile.authUserId) return

    if (result.status === 'canceled') return
    if (result.status === 'error') {
      setErrors((prev) => ({ ...prev, [side]: result.message }))
      return
    }
    setErrors((prev) => ({ ...prev, [side]: undefined, form: undefined }))
    if (side === 'front') setFront(result.asset)
    else setBack(result.asset)
  }

  const handleReload = async () => {
    if (reloading) return
    setReloading(true)
    try {
      const ok = await onReload()
      if (mountedRef.current && ok) setNeedsReload(false)
    } finally {
      if (mountedRef.current) setReloading(false)
    }
  }

  const handleSubmit = async () => {
    if (busyRef.current || needsReload || !canSubmit) return
    setFeedback('')
    const validation = validateKycSubmission({ idNumber, front, back })
    if (!validation.ok) {
      setErrors(validation.errors)
      return
    }

    busyRef.current = true
    setSubmitting(true)
    setErrors({})
    const targetAuthId = profile.authUserId
    try {
      const formData = buildKycFormData({
        idNumber: validation.idNumber,
        front: front as KycImageAsset,
        back: back as KycImageAsset
      })
      const updated = await api.submitKyc(formData)
      if (!mountedRef.current || ownerAuthIdRef.current !== targetAuthId) return
      setIdNumber('')
      setFront(null)
      setBack(null)
      onSubmitted(updated)
      await onReload()
      if (mountedRef.current) {
        setFeedback('Đã gửi hồ sơ KYC, vui lòng chờ quản trị viên xét duyệt.')
      }
    } catch (error) {
      if (!mountedRef.current || ownerAuthIdRef.current !== targetAuthId) return
      const message = error instanceof ApiError
        ? error.message
        : 'Không thể gửi hồ sơ KYC. Vui lòng thử lại.'
      setErrors({ form: message })
      const code = error instanceof ApiError ? error.code : ''
      if (!DETERMINISTIC_KYC_ERRORS.has(code)) {
        setNeedsReload(true)
      } else {
        await onReload()
      }
    } finally {
      busyRef.current = false
      if (mountedRef.current) setSubmitting(false)
    }
  }

  return (
    <View style={styles.section}>
      <Text style={styles.heading}>Xác thực danh tính (KYC)</Text>
      <Text style={styles.status}>Trạng thái: {KYC_STATUS_LABELS[effectiveStatus]}</Text>
      <Text style={styles.tier}>{KYC_TIER_LIMITS[effectiveTier]}</Text>

      {effectiveStatus === 'PENDING' ? (
        <Text style={styles.infoBox}>
          Hồ sơ đang được xét duyệt. Bạn có thể tải lại để cập nhật kết quả mới nhất từ máy chủ.
        </Text>
      ) : null}

      {effectiveStatus === 'APPROVED' ? (
        <Text style={styles.successBox}>Danh tính của bạn đã được xác thực.</Text>
      ) : null}

      {effectiveStatus === 'REJECTED' ? (
        <View style={styles.rejectBox}>
          <Text style={styles.rejectTitle}>Hồ sơ chưa được chấp thuận. Vui lòng gửi lại ảnh rõ nét.</Text>
          {kycStatus.kycRejectReason ? (
            <Text style={styles.rejectReason}>Lý do từ chối: {kycStatus.kycRejectReason}</Text>
          ) : null}
        </View>
      ) : null}

      {canSubmit ? (
        <View style={styles.form}>
          <View style={styles.field}>
            <Text style={styles.label}>Số CCCD / Passport</Text>
            <TextInput
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!submitting && !needsReload}
              onChangeText={setIdNumber}
              placeholder="Nhập số giấy tờ tùy thân"
              style={styles.input}
              value={idNumber}
            />
            {errors.idNumber ? <Text style={styles.error}>{errors.idNumber}</Text> : null}
          </View>

          {(['front', 'back'] as const).map((side) => {
            const asset = side === 'front' ? front : back
            const label = side === 'front' ? 'Ảnh mặt trước' : 'Ảnh mặt sau'
            return (
              <View key={side} style={styles.field}>
                <Text style={styles.label}>{label} (JPEG/PNG ≤ 5 MiB)</Text>
                <View style={styles.row}>
                  <TouchableOpacity
                    disabled={submitting || needsReload}
                    onPress={() => void handleSelectImage(side, 'library')}
                    style={[styles.secondaryBtn, (submitting || needsReload) && styles.disabled]}
                  >
                    <Text style={styles.secondaryBtnText}>Chọn từ thư viện</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={submitting || needsReload}
                    onPress={() => void handleSelectImage(side, 'camera')}
                    style={[styles.secondaryBtn, (submitting || needsReload) && styles.disabled]}
                  >
                    <Text style={styles.secondaryBtnText}>Chụp ảnh</Text>
                  </TouchableOpacity>
                </View>
                {asset ? (
                  <View style={styles.previewWrap}>
                    <Image source={{ uri: asset.uri }} style={styles.preview} resizeMode="contain" />
                    <TouchableOpacity
                      disabled={submitting}
                      onPress={() => (side === 'front' ? setFront(null) : setBack(null))}
                    >
                      <Text style={styles.clearLink}>Xóa ảnh tạm</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
                {errors[side] ? <Text style={styles.error}>{errors[side]}</Text> : null}
              </View>
            )
          })}

          {errors.form ? <Text style={styles.error}>{errors.form}</Text> : null}
          {feedback ? <Text style={styles.success}>{feedback}</Text> : null}

          {needsReload ? (
            <TouchableOpacity
              disabled={reloading}
              onPress={() => void handleReload()}
              style={[styles.secondaryBtn, reloading && styles.disabled]}
            >
              <Text style={styles.secondaryBtnText}>
                {reloading ? 'Đang tải lại trạng thái...' : 'Tải lại trạng thái hồ sơ'}
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              disabled={submitting}
              onPress={() => void handleSubmit()}
              style={[styles.primaryBtn, submitting && styles.disabled]}
            >
              <Text style={styles.primaryBtnText}>
                {submitting ? 'Đang gửi hồ sơ...' : 'Gửi xác thực KYC'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <TouchableOpacity
          disabled={reloading}
          onPress={() => void handleReload()}
          style={[styles.secondaryBtn, reloading && styles.disabled]}
        >
          <Text style={styles.secondaryBtnText}>
            {reloading ? 'Đang tải lại...' : 'Tải lại trạng thái KYC'}
          </Text>
        </TouchableOpacity>
      )}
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
  status: {
    color: '#0f172a',
    fontSize: 15,
    fontWeight: '600'
  },
  tier: {
    color: '#475569',
    fontSize: 13
  },
  infoBox: {
    backgroundColor: '#fef3c7',
    borderRadius: 8,
    color: '#92400e',
    fontSize: 13,
    padding: 10
  },
  successBox: {
    backgroundColor: '#dcfce7',
    borderRadius: 8,
    color: '#166534',
    fontSize: 13,
    padding: 10
  },
  rejectBox: {
    backgroundColor: '#fee2e2',
    borderRadius: 8,
    gap: 4,
    padding: 10
  },
  rejectTitle: {
    color: '#991b1b',
    fontSize: 13,
    fontWeight: '600'
  },
  rejectReason: {
    color: '#7f1d1d',
    fontSize: 13
  },
  form: {
    gap: 12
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
  row: {
    flexDirection: 'row',
    gap: 8
  },
  previewWrap: {
    alignItems: 'flex-start',
    gap: 6
  },
  preview: {
    backgroundColor: '#f8fafc',
    borderColor: '#e2e8f0',
    borderRadius: 8,
    borderWidth: 1,
    height: 160,
    width: '100%'
  },
  clearLink: {
    color: '#b42318',
    fontSize: 13,
    fontWeight: '600'
  },
  primaryBtn: {
    alignItems: 'center',
    backgroundColor: '#1456c0',
    borderRadius: 8,
    paddingVertical: 12
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600'
  },
  secondaryBtn: {
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderColor: '#cbd5e1',
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  secondaryBtnText: {
    color: '#1e293b',
    fontSize: 14,
    fontWeight: '600'
  },
  disabled: {
    opacity: 0.55
  },
  error: {
    color: '#b42318',
    fontSize: 13
  },
  success: {
    color: '#15803d',
    fontSize: 13
  }
})
