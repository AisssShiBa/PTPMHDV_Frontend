import { validateKycAsset } from './kyc.validation'
import type { KycImageAsset, KycImageSide, KycMediaPickerPort, KycPickerOutcome } from './types'

export type PickKycSideResult =
  | { status: 'selected'; asset: KycImageAsset }
  | { status: 'canceled' }
  | { status: 'error'; message: string }

/**
 * Safely invokes the injected D07 picker/camera adapter so denied permissions,
 * user cancellations, or invalid files never throw uncaught exceptions.
 */
export async function pickKycImageSafe(
  picker: KycMediaPickerPort | undefined,
  source: 'library' | 'camera',
  side: KycImageSide
): Promise<PickKycSideResult> {
  if (!picker) {
    return {
      status: 'error',
      message: 'Tính năng chọn/chụp ảnh chưa được cấu hình thiết bị (D07).'
    }
  }

  let outcome: KycPickerOutcome
  try {
    outcome = source === 'camera'
      ? await picker.captureFromCamera()
      : await picker.pickFromLibrary()
  } catch {
    return {
      status: 'error',
      message: source === 'camera'
        ? 'Không thể mở camera. Vui lòng kiểm tra quyền và thử lại.'
        : 'Không thể mở thư viện ảnh. Vui lòng kiểm tra quyền và thử lại.'
    }
  }

  if (outcome.status === 'canceled') {
    return { status: 'canceled' }
  }
  if (outcome.status === 'denied') {
    return {
      status: 'error',
      message: outcome.message || (source === 'camera'
        ? 'Bạn đã từ chối quyền truy cập camera.'
        : 'Bạn đã từ chối quyền truy cập thư viện ảnh.')
    }
  }
  if (outcome.status === 'error') {
    return {
      status: 'error',
      message: outcome.message || 'Không thể chọn ảnh giấy tờ. Vui lòng thử lại.'
    }
  }

  const validationError = validateKycAsset(outcome.asset, side)
  if (validationError) {
    return { status: 'error', message: validationError }
  }
  return { status: 'selected', asset: outcome.asset }
}
