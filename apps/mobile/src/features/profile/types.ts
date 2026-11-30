export type KycStatus = 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED'
export type NativeKycPhoto = { uri: string; name: string; mimeType: 'image/jpeg' | 'image/png' }
export type ProfileSnapshot = { id: string; authUserId: string; fullName: string | null; email: string; phone: string | null; address: string | null; kycStatus: KycStatus; kycTier: 0 | 1 | 2; hasKycDocument: boolean; kycRejectReason?: string }
export type ProfileView = 'account' | 'kyc'
