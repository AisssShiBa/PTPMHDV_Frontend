import type { KycImageAsset, KycImageSide } from './types'

export const MAX_KYC_FILE_SIZE = 5 * 1024 * 1024
export const ALLOWED_KYC_MIME_TYPES = ['image/jpeg', 'image/png'] as const

export type AllowedKycMimeType = (typeof ALLOWED_KYC_MIME_TYPES)[number]

export interface KycValidationErrors {
  idNumber?: string
  front?: string
  back?: string
  form?: string
}

const MIME_BY_EXTENSION: Record<string, AllowedKycMimeType> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png'
}

function extensionFromName(name?: string | null): string {
  if (!name) return ''
  const clean = name.split('?')[0]
  const dot = clean.lastIndexOf('.')
  return dot >= 0 ? clean.slice(dot).toLowerCase() : ''
}

export function resolveKycMimeType(asset: KycImageAsset): AllowedKycMimeType | null {
  const rawMime = asset.mimeType?.trim().toLowerCase()
  if (rawMime === 'image/jpg') return 'image/jpeg'
  if (rawMime === 'image/jpeg' || rawMime === 'image/png') {
    return rawMime
  }
  if (rawMime && rawMime.length > 0) {
    return null
  }
  const fromFile = MIME_BY_EXTENSION[extensionFromName(asset.fileName)]
  if (fromFile) return fromFile
  return MIME_BY_EXTENSION[extensionFromName(asset.uri)] ?? null
}

export function validateKycAsset(asset: KycImageAsset | null | undefined, side: KycImageSide): string | null {
  const sideLabel = side === 'front' ? 'mặt trước' : 'mặt sau'
  if (!asset || typeof asset.uri !== 'string' || asset.uri.trim().length === 0) {
    return `Vui lòng chọn ảnh ${sideLabel} giấy tờ.`
  }

  const mime = resolveKycMimeType(asset)
  if (!mime) {
    return `Ảnh ${sideLabel} chỉ hỗ trợ định dạng JPEG hoặc PNG.`
  }

  const size = asset.fileSize ?? (asset.file ? asset.file.size : null)
  if (typeof size !== 'number' || !Number.isFinite(size) || size <= 0) {
    return `Không đọc được dung lượng ảnh ${sideLabel}. Vui lòng chọn lại ảnh hợp lệ.`
  }
  if (size > MAX_KYC_FILE_SIZE) {
    return `Ảnh ${sideLabel} vượt quá giới hạn 5 MiB.`
  }

  return null
}

export function validateKycSubmission(input: {
  idNumber: string
  front: KycImageAsset | null | undefined
  back: KycImageAsset | null | undefined
}): { ok: true; idNumber: string } | { ok: false; errors: KycValidationErrors } {
  const errors: KycValidationErrors = {}
  const trimmedId = input.idNumber.trim()
  if (trimmedId.length === 0) {
    errors.idNumber = 'Vui lòng nhập số CCCD hoặc Passport.'
  } else if (trimmedId.length > 50) {
    errors.idNumber = 'Số giấy tờ tối đa 50 ký tự.'
  }

  const frontError = validateKycAsset(input.front, 'front')
  if (frontError) errors.front = frontError

  const backError = validateKycAsset(input.back, 'back')
  if (backError) errors.back = backError

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors }
  }
  return { ok: true, idNumber: trimmedId }
}

function appendRnFile(form: FormData, field: KycImageSide, asset: KycImageAsset): void {
  const mime = resolveKycMimeType(asset) ?? 'image/jpeg'
  const ext = mime === 'image/png' ? 'png' : 'jpg'
  const fallbackName = `kyc-${field}.${ext}`
  if (asset.file) {
    form.append(field, asset.file, asset.fileName || fallbackName)
    return
  }
  const rnFile = {
    uri: asset.uri,
    name: asset.fileName || fallbackName,
    type: mime
  }
  form.append(field, rnFile as unknown as Blob)
}

export function buildKycFormData(input: {
  idNumber: string
  front: KycImageAsset
  back: KycImageAsset
}): FormData {
  const form = new FormData()
  form.append('idNumber', input.idNumber.trim())
  appendRnFile(form, 'front', input.front)
  appendRnFile(form, 'back', input.back)
  return form
}
