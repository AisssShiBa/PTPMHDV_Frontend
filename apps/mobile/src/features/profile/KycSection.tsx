import { useEffect, useRef, useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { ApiError } from '@finvault/api-client'
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  FileImage,
  ShieldCheck,
  Trash2,
  XCircle
} from 'lucide-react-native'
import { Button } from '../../components/Button'
import { TextField } from '../../components/TextField'
import { colors, radii, sizes, spacing, typography } from '../../theme/tokens'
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
  api: Pick<ProfileApiPort, 'submitKyc' | 'getKycDocument' | 'requestTier2Upgrade'>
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

const TIER_CARDS: ReadonlyArray<{
  tier: KycTier
  label: string
  subtitle: string
  description: string
  perTransfer: string
  daily: string
  monthly: string
  condition?: string
}> = [
  {
    tier: 0,
    label: 'Cấp 0',
    subtitle: 'Khởi tạo',
    description: 'Mới đăng ký tài khoản bằng email',
    perTransfer: '200.000 ₫',
    daily: '500.000 ₫',
    monthly: '2.000.000 ₫'
  },
  {
    tier: 1,
    label: 'Cấp 1',
    subtitle: 'CCCD 2 mặt',
    description: 'Đã xác minh CCCD / KYC cơ bản',
    perTransfer: '10.000.000 ₫',
    daily: '20.000.000 ₫',
    monthly: '100.000.000 ₫',
    condition: 'Điều kiện: Nộp ảnh CCCD 2 mặt & chờ quản trị viên phê duyệt'
  },
  {
    tier: 2,
    label: 'Cấp 2',
    subtitle: 'Quản trị duyệt',
    description: 'Hạn mức cao nhất hệ thống',
    perTransfer: '50.000.000 ₫',
    daily: '100.000.000 ₫',
    monthly: '500.000.000 ₫',
    condition: 'Điều kiện: Theo chính sách phân cấp và phê duyệt từ hệ thống quản trị'
  }
]

const DETERMINISTIC_KYC_ERRORS = new Set([
  'INVALID_IMAGE',
  'INVALID_UPLOAD',
  'KYC_DOCUMENT_REQUIRED',
  'KYC_DOCUMENTS_REQUIRED',
  'FILE_TOO_LARGE',
  'VALIDATION_ERROR'
])

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return 'Đã sẵn sàng'
  const mb = bytes / (1024 * 1024)
  if (mb >= 1) return `${mb.toFixed(1)} MB • Đã sẵn sàng`
  return `${Math.max(1, Math.round(bytes / 1024))} KB • Đã sẵn sàng`
}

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
  const [docFrontUrl, setDocFrontUrl] = useState<string | null>(null)
  const [docBackUrl, setDocBackUrl] = useState<string | null>(null)
  const [docLoading, setDocLoading] = useState(false)
  const [docError, setDocError] = useState('')
  const [tier2Reason, setTier2Reason] = useState('')
  const [tier2Submitting, setTier2Submitting] = useState(false)
  const [tier2Error, setTier2Error] = useState('')
  const [tier2Success, setTier2Success] = useState('')
  const docAbortRef = useRef<AbortController | null>(null)
  const docExpiryRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const busyRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => () => {
    docAbortRef.current?.abort()
    clearTimeout(docExpiryRef.current)
  }, [profile.authUserId])

  const clearViewedDocs = () => {
    setDocFrontUrl(null)
    setDocBackUrl(null)
    clearTimeout(docExpiryRef.current)
  }

  const handleRequestTier2 = async () => {
    if (!api.requestTier2Upgrade || tier2Submitting) return
    setTier2Submitting(true)
    setTier2Error('')
    setTier2Success('')
    try {
      const updated = await api.requestTier2Upgrade(tier2Reason)
      if (!mountedRef.current) return
      setTier2Reason('')
      setTier2Success('Đã gửi yêu cầu nâng cấp lên Cấp 2. Vui lòng chờ Quản trị viên xét duyệt.')
      onSubmitted(updated)
    } catch (err) {
      if (mountedRef.current) {
        setTier2Error(err instanceof Error ? err.message : 'Không thể gửi yêu cầu nâng cấp Cấp 2.')
      }
    } finally {
      if (mountedRef.current) setTier2Submitting(false)
    }
  }

  const handleViewDocuments = async () => {
    if (!api.getKycDocument) return
    docAbortRef.current?.abort()
    clearTimeout(docExpiryRef.current)
    const controller = new AbortController()
    docAbortRef.current = controller
    setDocLoading(true)
    setDocError('')
    clearViewedDocs()
    try {
      const doc = await api.getKycDocument(profile.authUserId, controller.signal)
      if (controller.signal.aborted || !mountedRef.current) return
      const frontUrl = doc.frontUrl || doc.url
      const parsedFront = new URL(frontUrl)
      if (!['http:', 'https:'].includes(parsedFront.protocol) || !(doc.expiresIn > 0)) {
        throw new Error('Liên kết ảnh không hợp lệ.')
      }
      if (doc.backUrl) {
        const parsedBack = new URL(doc.backUrl)
        if (!['http:', 'https:'].includes(parsedBack.protocol)) {
          throw new Error('Liên kết ảnh mặt sau không hợp lệ.')
        }
      }
      setDocFrontUrl(frontUrl)
      setDocBackUrl(doc.backUrl ?? null)
      docExpiryRef.current = setTimeout(() => {
        if (!mountedRef.current) return
        setDocFrontUrl(null)
        setDocBackUrl(null)
        setDocError('Liên kết xem ảnh đã hết hạn. Bạn có thể mở lại ảnh.')
      }, doc.expiresIn * 1000)
    } catch (err) {
      if (!controller.signal.aborted && mountedRef.current) {
        setDocError(err instanceof Error ? err.message : 'Không thể mở ảnh giấy tờ. Vui lòng thử lại.')
      }
    } finally {
      if (!controller.signal.aborted && mountedRef.current) {
        setDocLoading(false)
      }
    }
  }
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
    <View style={styles.root}>
      {/* Lộ trình nâng cấp tài khoản */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Lộ trình nâng cấp tài khoản</Text>
          <View style={styles.pillPrimary}>
            <Text style={styles.pillPrimaryText}>Đang ở Cấp {effectiveTier}</Text>
          </View>
        </View>

        <View style={styles.roadmap}>
          {TIER_CARDS.map((item) => {
            const reached = item.tier <= effectiveTier
            const isCurrent = item.tier === effectiveTier
            return (
              <View key={item.tier} style={styles.roadmapStep}>
                <View
                  style={[
                    styles.stepCircle,
                    reached && styles.stepCircleActive
                  ]}
                >
                  <Text style={reached ? styles.stepNumberActive : styles.stepNumberMuted}>
                    {item.tier}
                  </Text>
                </View>
                <Text style={isCurrent ? styles.stepLabelActive : styles.stepLabel}>
                  {item.label}
                </Text>
                <Text style={styles.caption}>
                  {isCurrent ? 'Hiện tại' : item.subtitle}
                </Text>
              </View>
            )
          })}
        </View>
      </View>

      {/* Status Banner per KYC state */}
      {effectiveStatus === 'PENDING' ? (
        <View style={[styles.statusCard, { backgroundColor: colors.warningBackground }]}>
          <View style={styles.rowBetween}>
            <View style={styles.rowIcon}>
              <Clock size={18} color={colors.warning} />
              <Text style={[styles.statusTitle, { color: colors.warning }]}>
                Hồ sơ đang chờ phê duyệt
              </Text>
            </View>
            <View style={styles.pillWarning}>
              <Text style={styles.pillWarningText}>Đang xử lý</Text>
            </View>
          </View>
          <Text style={[styles.statusBody, { color: colors.warning }]}>
            Quản trị viên đang xử lý theo thứ tự gửi. Bạn sẽ nhận được thông báo khi có kết quả.
          </Text>
        </View>
      ) : null}

      {effectiveStatus === 'APPROVED' ? (
        <View style={[styles.statusCard, { backgroundColor: colors.successBackground }]}>
          <View style={styles.rowBetween}>
            <View style={styles.rowIcon}>
              <CheckCircle2 size={18} color={colors.success} />
              <Text style={[styles.statusTitle, { color: colors.success }]}>
                Tài khoản đã xác minh Cấp {effectiveTier}
              </Text>
            </View>
            <View style={styles.pillSuccess}>
              <Text style={styles.pillSuccessText}>Đã định danh</Text>
            </View>
          </View>
          <Text style={[styles.statusBody, { color: colors.success }]}>
            Hồ sơ CCCD đã được phê duyệt hợp lệ. Hạn mức giao dịch ví theo cấp hiện tại đã được
            kích hoạt.
          </Text>
        </View>
      ) : null}

      {effectiveStatus === 'REJECTED' ? (
        <View style={[styles.statusCard, { backgroundColor: colors.errorBackground }]}>
          <View style={styles.rowBetween}>
            <View style={styles.rowIcon}>
              <XCircle size={18} color={colors.error} />
              <Text style={[styles.statusTitle, { color: colors.error }]}>
                Hồ sơ xác minh bị từ chối
              </Text>
            </View>
            <View style={styles.pillError}>
              <Text style={styles.pillErrorText}>Từ chối</Text>
            </View>
          </View>
          {kycStatus.kycRejectReason ? (
            <Text style={[styles.statusBodyStrong, { color: colors.error }]}>
              Lý do từ chối: {kycStatus.kycRejectReason}
            </Text>
          ) : null}
          <Text style={[styles.statusBody, { color: colors.error }]}>
            Vui lòng chuẩn bị lại ảnh rõ nét, không bị lóa và nộp lại hồ sơ bên dưới.
          </Text>
        </View>
      ) : null}

      {/* Hạn mức giao dịch theo cấp */}
      <View style={styles.sectionGap}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Hạn mức giao dịch theo cấp</Text>
          <Text style={styles.caption}>Trạng thái: {KYC_STATUS_LABELS[effectiveStatus]}</Text>
        </View>

        {TIER_CARDS.map((item) => {
          const isCurrent = item.tier === effectiveTier
          const isTarget = item.tier === effectiveTier + 1
          return (
            <View
              key={item.tier}
              style={[styles.card, isCurrent && styles.activeTierCard]}
            >
              <View style={styles.rowBetween}>
                <View style={styles.rowIcon}>
                  <ShieldCheck
                    size={18}
                    color={isCurrent ? colors.primary : colors.textMuted}
                  />
                  <Text style={styles.sectionTitle}>Tài khoản {item.label}</Text>
                </View>
                <View style={isCurrent ? styles.pillPrimary : styles.pillNeutral}>
                  <Text style={isCurrent ? styles.pillPrimaryText : styles.pillNeutralText}>
                    {isCurrent ? 'Cấp hiện tại' : isTarget ? 'Mục tiêu' : 'Nâng cao'}
                  </Text>
                </View>
              </View>

              <Text style={styles.caption}>{item.description}</Text>

              <View style={styles.limitGrid}>
                <View style={styles.limitTile}>
                  <Text style={styles.caption}>Mỗi lần</Text>
                  <Text style={styles.limitValue}>{item.perTransfer}</Text>
                </View>
                <View style={styles.limitTile}>
                  <Text style={styles.caption}>Mỗi ngày</Text>
                  <Text style={styles.limitValue}>{item.daily}</Text>
                </View>
                <View style={styles.limitTile}>
                  <Text style={styles.caption}>Mỗi tháng</Text>
                  <Text style={styles.limitValue}>{item.monthly}</Text>
                </View>
              </View>

              {item.condition ? <Text style={styles.caption}>{item.condition}</Text> : null}
            </View>
          )
        })}
      </View>

      {/* Form nộp hồ sơ CCCD */}
      {canSubmit ? (
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Nộp hồ sơ CCCD để lên Cấp 1</Text>
            <View style={styles.pillPrimary}>
              <Text style={styles.pillPrimaryText}>
                {front && back ? '2/2 ảnh' : front || back ? '1/2 ảnh' : '0/2 ảnh'}
              </Text>
            </View>
          </View>

          <TextField
            label="Số CCCD / Passport *"
            autoCapitalize="characters"
            autoCorrect={false}
            editable={!submitting && !needsReload}
            error={errors.idNumber}
            placeholder="Nhập số giấy tờ tùy thân"
            value={idNumber}
            onChangeText={setIdNumber}
          />

          {(['front', 'back'] as const).map((side) => {
            const asset = side === 'front' ? front : back
            const label = side === 'front' ? 'Ảnh mặt trước CCCD *' : 'Ảnh mặt sau CCCD *'
            const placeholderText =
              side === 'front'
                ? 'Tải ảnh mặt trước căn cước (JPEG/PNG ≤ 5 MiB)'
                : 'Tải ảnh mặt sau có chip/mã vạch (JPEG/PNG ≤ 5 MiB)'
            const disabled = submitting || needsReload

            return (
              <View key={side} style={styles.uploadBlock}>
                <View style={styles.rowBetween}>
                  <Text style={styles.uploadLabel}>{label}</Text>
                  <Text style={asset ? styles.readyText : styles.caption}>
                    {asset ? 'Đã chọn ảnh' : 'Chưa có ảnh'}
                  </Text>
                </View>

                {asset ? (
                  <View style={styles.previewCard}>
                    <Image
                      source={{ uri: asset.uri }}
                      style={styles.preview}
                      resizeMode="contain"
                    />
                    <View style={styles.rowBetween}>
                      <View style={styles.grow}>
                        <Text style={styles.fileName} numberOfLines={1}>
                          {asset.fileName || (side === 'front' ? 'cccd_mat_truoc.jpg' : 'cccd_mat_sau.jpg')}
                        </Text>
                        <Text style={styles.readyText}>{formatFileSize(asset.fileSize)}</Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Xóa ${label}`}
                        disabled={submitting}
                        onPress={() => (side === 'front' ? setFront(null) : setBack(null))}
                        style={({ pressed }) => [
                          styles.deleteBtn,
                          pressed && styles.pressed
                        ]}
                      >
                        <Trash2 size={16} color={colors.error} />
                        <Text style={styles.deleteBtnText}>Xóa</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <View style={styles.uploadDropzone}>
                    <FileImage size={28} color={colors.textMuted} />
                    <Text style={styles.uploadHint}>{placeholderText}</Text>
                    <View style={styles.uploadActions}>
                      <Pressable
                        accessibilityRole="button"
                        disabled={disabled}
                        onPress={() => void handleSelectImage(side, 'camera')}
                        style={({ pressed }) => [
                          styles.uploadActionBtn,
                          pressed && !disabled && styles.pressed,
                          disabled && styles.disabled
                        ]}
                      >
                        <Camera size={16} color={colors.primary} />
                        <Text style={styles.uploadActionText}>Chụp ảnh</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        disabled={disabled}
                        onPress={() => void handleSelectImage(side, 'library')}
                        style={({ pressed }) => [
                          styles.uploadActionBtn,
                          pressed && !disabled && styles.pressed,
                          disabled && styles.disabled
                        ]}
                      >
                        <FileImage size={16} color={colors.primary} />
                        <Text style={styles.uploadActionText}>Thư viện</Text>
                      </Pressable>
                    </View>
                  </View>
                )}

                {errors[side] ? (
                  <View style={styles.errorBanner}>
                    <AlertCircle size={16} color={colors.error} />
                    <Text style={styles.errorText}>{errors[side]}</Text>
                  </View>
                ) : null}
              </View>
            )
          })}

          <Text style={styles.caption}>
            Định dạng JPEG hoặc PNG, tối đa 5 MiB mỗi ảnh. Chụp rõ ràng 4 góc, không lóa và không
            che khuất thông tin.
          </Text>

          {errors.form ? (
            <View style={styles.errorBanner}>
              <AlertCircle size={18} color={colors.error} />
              <Text style={styles.errorText}>{errors.form}</Text>
            </View>
          ) : null}

          {feedback ? (
            <View style={styles.successBanner}>
              <CheckCircle2 size={18} color={colors.success} />
              <Text style={styles.successText}>{feedback}</Text>
            </View>
          ) : null}

          {needsReload ? (
            <Button
              label="Tải lại trạng thái hồ sơ"
              variant="secondary"
              loading={reloading}
              loadingLabel="Đang tải lại trạng thái..."
              onPress={() => void handleReload()}
            />
          ) : (
            <Button
              label={effectiveStatus === 'REJECTED' ? 'Nộp lại hồ sơ' : 'Gửi hồ sơ'}
              loading={submitting}
              loadingLabel="Đang tải và mã hóa hồ sơ..."
              onPress={() => void handleSubmit()}
            />
          )}
        </View>
      ) : (
        <Button
          label="Tải lại trạng thái KYC"
          variant="secondary"
          loading={reloading}
          loadingLabel="Đang tải lại..."
          onPress={() => void handleReload()}
        />
      )}

      {effectiveStatus === 'APPROVED' && effectiveTier === 1 && api.requestTier2Upgrade ? (
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Nâng cấp lên Cấp 2</Text>
            <View style={styles.pillWarning}>
              <Text style={styles.pillWarningText}>
                {(profile as UserProfile & { tier2RequestStatus?: string | null }).tier2RequestStatus === 'PENDING'
                  ? 'Chờ duyệt'
                  : 'Cấp 1'}
              </Text>
            </View>
          </View>
          {(profile as UserProfile & { tier2RequestStatus?: string | null }).tier2RequestStatus === 'PENDING' ? (
            <Text style={styles.caption}>
              Bạn đã gửi yêu cầu nâng cấp lên Cấp 2 và đang chờ Quản trị viên xét duyệt.
            </Text>
          ) : (
            <>
              <Text style={styles.caption}>
                Tài khoản đã xác thực Cấp 1. Bạn có thể gửi yêu cầu nâng cấp lên Cấp 2 để tăng hạn mức giao dịch.
              </Text>
              <TextField
                label="Ghi chú nhu cầu (không bắt buộc)"
                placeholder="VD: Nâng hạn mức giao dịch hàng ngày"
                value={tier2Reason}
                editable={!tier2Submitting}
                onChangeText={setTier2Reason}
              />
              {tier2Error ? (
                <View style={styles.errorBanner}>
                  <AlertCircle size={16} color={colors.error} />
                  <Text style={styles.errorText}>{tier2Error}</Text>
                </View>
              ) : null}
              {tier2Success ? (
                <View style={styles.successBanner}>
                  <CheckCircle2 size={16} color={colors.success} />
                  <Text style={styles.successText}>{tier2Success}</Text>
                </View>
              ) : null}
              <Button
                label="Yêu cầu lên Cấp 2"
                loading={tier2Submitting}
                loadingLabel="Đang gửi yêu cầu..."
                onPress={() => void handleRequestTier2()}
              />
            </>
          )}
        </View>
      ) : null}

      {profile.hasKycDocument && api.getKycDocument ? (
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Ảnh giấy tờ đã gửi</Text>
            <View style={styles.pillNeutral}>
              <Text style={styles.pillNeutralText}>Có thời hạn</Text>
            </View>
          </View>
          <Button
            label={docFrontUrl ? 'Tải lại ảnh giấy tờ' : 'Xem giấy tờ đã gửi'}
            variant="secondary"
            loading={docLoading}
            loadingLabel="Đang mở ảnh..."
            onPress={() => void handleViewDocuments()}
          />
          {docError ? (
            <View style={styles.errorBanner}>
              <AlertCircle size={16} color={colors.error} />
              <Text style={styles.errorText}>{docError}</Text>
            </View>
          ) : null}
          {docFrontUrl ? (
            <View style={styles.sectionGap}>
              <View style={styles.previewCard}>
                <Text style={styles.uploadLabel}>Mặt trước</Text>
                <Image
                  source={{ uri: docFrontUrl }}
                  style={styles.preview}
                  resizeMode="contain"
                />
              </View>
              {docBackUrl ? (
                <View style={styles.previewCard}>
                  <Text style={styles.uploadLabel}>Mặt sau</Text>
                  <Image
                    source={{ uri: docBackUrl }}
                    style={styles.preview}
                    resizeMode="contain"
                  />
                </View>
              ) : null}
              <Button
                label="Đóng ảnh"
                variant="secondary"
                onPress={clearViewedDocs}
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    gap: spacing.lg
  },
  sectionGap: {
    gap: spacing.md
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md
  },
  activeTierCard: {
    borderColor: colors.primary,
    borderWidth: 1.5
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm
  },
  rowIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 1
  },
  sectionTitle: {
    ...typography.sectionTitle,
    color: colors.text
  },
  caption: {
    ...typography.caption,
    color: colors.textMuted
  },
  grow: {
    flex: 1,
    minWidth: 0
  },
  roadmap: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: spacing.xs
  },
  roadmapStep: {
    alignItems: 'center',
    gap: spacing.xs,
    flex: 1
  },
  stepCircle: {
    width: 32,
    height: 32,
    borderRadius: radii.pill,
    backgroundColor: colors.disabled,
    alignItems: 'center',
    justifyContent: 'center'
  },
  stepCircleActive: {
    backgroundColor: colors.primary
  },
  stepNumberActive: {
    ...typography.button,
    color: colors.primaryForeground
  },
  stepNumberMuted: {
    ...typography.button,
    color: colors.textMuted
  },
  stepLabel: {
    ...typography.caption,
    color: colors.textMuted
  },
  stepLabelActive: {
    ...typography.caption,
    color: colors.primary,
    fontFamily: 'BeVietnamPro-SemiBold'
  },
  statusCard: {
    borderRadius: radii.card,
    padding: spacing.lg,
    gap: spacing.sm
  },
  statusTitle: {
    ...typography.sectionTitle,
    flexShrink: 1
  },
  statusBody: {
    ...typography.body
  },
  statusBodyStrong: {
    ...typography.label,
    fontFamily: 'BeVietnamPro-SemiBold'
  },
  pillPrimary: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill
  },
  pillPrimaryText: {
    ...typography.caption,
    color: colors.primary,
    fontFamily: 'BeVietnamPro-SemiBold'
  },
  pillNeutral: {
    backgroundColor: colors.background,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill
  },
  pillNeutralText: {
    ...typography.caption,
    color: colors.textMuted
  },
  pillWarning: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill
  },
  pillWarningText: {
    ...typography.caption,
    color: colors.warning,
    fontFamily: 'BeVietnamPro-SemiBold'
  },
  pillSuccess: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill
  },
  pillSuccessText: {
    ...typography.caption,
    color: colors.success,
    fontFamily: 'BeVietnamPro-SemiBold'
  },
  pillError: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill
  },
  pillErrorText: {
    ...typography.caption,
    color: colors.error,
    fontFamily: 'BeVietnamPro-SemiBold'
  },
  limitGrid: {
    flexDirection: 'row',
    gap: spacing.sm
  },
  limitTile: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: radii.small,
    padding: spacing.sm,
    gap: 2
  },
  limitValue: {
    ...typography.caption,
    color: colors.text,
    fontFamily: 'BeVietnamPro-SemiBold'
  },
  uploadBlock: {
    gap: spacing.sm
  },
  uploadLabel: {
    ...typography.label,
    color: colors.text
  },
  uploadDropzone: {
    minHeight: 144,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.inputBorder,
    borderRadius: radii.control,
    backgroundColor: colors.background,
    padding: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md
  },
  uploadHint: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center'
  },
  uploadActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    width: '100%'
  },
  uploadActionBtn: {
    flex: 1,
    minHeight: sizes.minimumTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radii.control,
    paddingHorizontal: spacing.md
  },
  uploadActionText: {
    ...typography.button,
    color: colors.primary
  },
  previewCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.control,
    backgroundColor: colors.background,
    padding: spacing.md,
    gap: spacing.sm
  },
  preview: {
    width: '100%',
    height: 164,
    borderRadius: radii.small,
    backgroundColor: colors.surface
  },
  fileName: {
    ...typography.label,
    color: colors.text
  },
  readyText: {
    ...typography.caption,
    color: colors.success,
    fontFamily: 'BeVietnamPro-SemiBold'
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.errorBackground,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.small
  },
  deleteBtnText: {
    ...typography.caption,
    color: colors.error,
    fontFamily: 'BeVietnamPro-SemiBold'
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
  },
  pressed: {
    opacity: 0.75
  },
  disabled: {
    opacity: 0.5
  }
})
