export type KycStatus = 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED'
export type KycTier = 0 | 1 | 2
export type Tier2RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | null

export interface UserProfile {
  id: string
  authUserId: string
  email: string
  fullName: string | null
  phone: string | null
  address: string | null
  kycStatus: KycStatus
  kycTier: KycTier
  tier2RequestStatus?: Tier2RequestStatus
  tier2RequestReason?: string | null
  tier2RequestedAt?: string | null
  idNumber: string | null
  hasKycDocument: boolean
  createdAt: string
  updatedAt: string
  version: number
}

export interface UpdateUserDto {
  fullName?: string
  phone?: string
  address?: string
}

export interface SubmitKycDto {
  idNumber: string
  front: File
  back: File
}

export interface KycDocument {
  url: string
  frontUrl?: string
  backUrl?: string | null
  expiresIn: number
}

export interface UserKycStatus {
  kycStatus: KycStatus
  kycTier: KycTier
  hasKycDocument: boolean
  kycRejectReason?: string
  tier2RequestStatus?: Tier2RequestStatus
  tier2RequestReason?: string | null
  tier2RequestedAt?: string | null
}
