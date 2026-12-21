import { toUnsignedUpperName } from '../../lib/money'
import type { ProfileFormValues, ProfileIdentityMap, UpdateUserProfileDto, UserProfile } from './types'

export const ALLOWED_PROFILE_FIELDS = ['fullName', 'phone'] as const
export type AllowedProfileField = (typeof ALLOWED_PROFILE_FIELDS)[number]

const FIELD_MAX_LENGTH: Record<AllowedProfileField, number> = {
  fullName: 200,
  phone: 30
}

const FIELD_LABELS: Record<AllowedProfileField, string> = {
  fullName: 'Họ và tên',
  phone: 'Số điện thoại'
}

export type ProfileFieldErrors = Partial<Record<AllowedProfileField | 'form', string>>

export function mapProfileIdentity(profile: Pick<UserProfile, 'id' | 'authUserId'>): ProfileIdentityMap {
  return {
    authUserId: profile.authUserId,
    profileId: profile.id
  }
}

export function profileToFormValues(
  profile: Pick<UserProfile, 'fullName' | 'phone' | 'address'>
): ProfileFormValues {
  return {
    fullName: toUnsignedUpperName(profile.fullName),
    phone: profile.phone ?? '',
    address: profile.address ?? ''
  }
}

/**
 * Validates editable profile inputs without converting untouched server `null`
 * fields into fake empty strings or allowing privileged fields like `kycTier`.
 */
export function validateProfileValues(
  profile: Pick<UserProfile, 'fullName' | 'phone' | 'address'>,
  values: ProfileFormValues | Record<string, unknown>
): { ok: true; payload: UpdateUserProfileDto } | { ok: false; errors: ProfileFieldErrors } {
  const errors: ProfileFieldErrors = {}
  const record = values as Record<string, unknown>

  if ('kycTier' in record || 'kycStatus' in record) {
    errors.form = 'Không thể chỉnh sửa cấp hoặc trạng thái KYC từ giao diện người dùng.'
    return { ok: false, errors }
  }

  const normalizedValues: ProfileFormValues = {
    fullName: typeof record.fullName === 'string' ? toUnsignedUpperName(record.fullName) : '',
    phone: typeof record.phone === 'string' ? record.phone : '',
    address: ''
  }

  for (const field of ALLOWED_PROFILE_FIELDS) {
    const trimmed = normalizedValues[field].trim()
    if (trimmed.length > FIELD_MAX_LENGTH[field]) {
      errors[field] = `${FIELD_LABELS[field]} tối đa ${FIELD_MAX_LENGTH[field]} ký tự.`
      continue
    }
    const existing = profile[field]
    if (existing !== null && existing.trim().length > 0 && trimmed.length === 0) {
      errors[field] = 'Vui lòng nhập giá trị thay thế; hiện chưa thể xóa thông tin đã lưu.'
    }
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors }
  }

  const payload = buildProfileUpdate(profile, normalizedValues)
  return { ok: true, payload }
}

export function buildProfileUpdate(
  profile: Pick<UserProfile, 'fullName' | 'phone' | 'address'>,
  values: ProfileFormValues
): UpdateUserProfileDto {
  const payload: UpdateUserProfileDto = {}
  for (const field of ALLOWED_PROFILE_FIELDS) {
    const trimmed = field === 'fullName' ? toUnsignedUpperName(values[field]) : values[field].trim()
    const current = field === 'fullName' ? toUnsignedUpperName(profile[field]) : (profile[field] ?? '')
    if (trimmed.length === 0) {
      // Preserve null instead of emitting empty string.
      continue
    }
    if (trimmed !== current) {
      payload[field] = trimmed
    }
  }
  return payload
}
