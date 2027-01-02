import type { KycStatus, KycTier, UpdateUserProfileDto, UserKycStatus, UserProfile } from '@finvault/api-client'

export type { KycStatus, KycTier, UpdateUserProfileDto, UserKycStatus, UserProfile }

export type NativeKycPhoto = { uri: string; name: string; mimeType: 'image/jpeg' | 'image/png' }
export type ProfileSnapshot = {
  id: string
  authUserId: string
  fullName: string | null
  email: string
  phone: string | null
  address: string | null
  kycStatus: KycStatus
  kycTier: 0 | 1 | 2
  hasKycDocument: boolean
  kycRejectReason?: string
}
export type ProfileView = 'account' | 'kyc'

export interface ProfileIdentityMap {
  authUserId: string
  profileId: string
}

export interface ProfileFormValues {
  fullName: string
  phone: string
  address: string
}

export interface KycImageAsset {
  uri: string
  mimeType?: string | null
  fileName?: string | null
  fileSize?: number | null
  file?: Blob
}

export type KycImageSide = 'front' | 'back'

export type KycPickerOutcome =
  | { status: 'selected'; asset: KycImageAsset }
  | { status: 'canceled' }
  | { status: 'denied'; message: string }
  | { status: 'error'; message: string }

export interface KycMediaPickerPort {
  pickFromLibrary(): Promise<KycPickerOutcome>
  captureFromCamera(): Promise<KycPickerOutcome>
}

export interface KycDocumentUrls {
  url: string
  frontUrl?: string
  backUrl?: string | null
  expiresIn: number
}

export interface ProfileApiPort {
  getMe(signal?: AbortSignal): Promise<UserProfile>
  getByAuth(authUserId: string, signal?: AbortSignal): Promise<UserProfile>
  updateProfile(authUserId: string, payload: UpdateUserProfileDto, signal?: AbortSignal): Promise<UserProfile>
  getMyKyc(signal?: AbortSignal): Promise<UserKycStatus>
  submitKyc(body: FormData, signal?: AbortSignal): Promise<UserProfile>
  getKycDocument?(authUserId: string, signal?: AbortSignal): Promise<KycDocumentUrls>
  requestTier2Upgrade?(reason?: string, signal?: AbortSignal): Promise<UserProfile>
}
