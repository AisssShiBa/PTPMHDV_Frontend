import type {
  MerchantQrVerifyResult,
  OwnerType,
  P2pCheckoutResponse,
  P2pQuoteResponse,
  PaymentRecordResponse,
  PinVerifyResponse
} from '@finvault/api-client'

export type {
  MerchantQrVerifyResult,
  OwnerType,
  P2pCheckoutResponse,
  P2pQuoteResponse,
  PaymentRecordResponse,
  PinVerifyResponse
}

export type WebLoginQr = { qrId: string; nonce: string; expiresAt: string }
export type QrScanResult = { kind: 'web-login'; payload: WebLoginQr } | { kind: 'merchant-payment'; rawPayload: string }
export type QrView = 'scan' | 'permission' | 'login-confirm' | 'merchant-confirm'

export type CameraPermissionState = 'undetermined' | 'granted' | 'denied' | 'blocked' | 'unavailable'

export interface MerchantQrDecodedShape {
  version: 1
  merchantId: string
  outletId: string
  outletCode: string
  issuedAt: number
}

export type QrScanIntent =
  | { kind: 'MERCHANT_PAYMENT'; token: string; shape: MerchantQrDecodedShape }
  | { kind: 'QR_LOGIN'; qrId: string; nonce: string }
  | { kind: 'PAYMENT_APPROVAL'; paymentId: string; amount?: string; title?: string }
  | { kind: 'P2P_TRANSFER'; recipient: string; fullName?: string }
  | { kind: 'TRAVEL_TICKET'; bookingCode: string; operator?: string; route?: string; departDate?: string }
  | { kind: 'INVALID'; reason: string }

export interface MerchantPaymentHandoff {
  destinationUserId: string
  destinationOwnerType: 'MERCHANT'
  merchantId: string
  outletId: string
  outletCode: string
  outletName: string
  businessName: string
  amount: string
  note?: string
}

export interface QrCameraScannerPort {
  getPermissionStatus(): Promise<CameraPermissionState>
  requestPermission(): Promise<CameraPermissionState>
}

export interface QrApiPort {
  verifyMerchantQr(token: string, signal?: AbortSignal): Promise<MerchantQrVerifyResult>
  confirmQrLogin(payload: { qrId: string; nonce: string }, signal?: AbortSignal): Promise<void>
  p2pQuote?(
    payload: { destinationUserId: string; destinationOwnerType?: OwnerType; amount: string },
    signal?: AbortSignal
  ): Promise<P2pQuoteResponse>
  p2pCheckout?(
    payload: { destinationUserId: string; destinationOwnerType?: OwnerType; amount: string; note?: string },
    idempotencyKey: string,
    signal?: AbortSignal
  ): Promise<P2pCheckoutResponse>
  merchantCheckout?(
    payload: { qrToken: string; amount: string; note?: string },
    idempotencyKey: string,
    signal?: AbortSignal
  ): Promise<P2pCheckoutResponse>
  verifyPin?(payload: { pin: string; paymentId: string; amount: string }): Promise<PinVerifyResponse>
  confirmPayment?(paymentId: string, transactionToken: string, signal?: AbortSignal): Promise<{ status: string }>
  getPaymentById?(id: string, signal?: AbortSignal): Promise<PaymentRecordResponse>
}

export type PaymentApprovalRecord = PaymentRecordResponse & {
  type?: string
  note?: string | null
  holdExpiresAt?: string | null
}

export type QrScannerPhase =
  | { step: 'PERMISSION_REQUIRED'; permission: CameraPermissionState }
  | { step: 'SCANNING' }
  | { step: 'VERIFYING'; intent: Exclude<QrScanIntent, { kind: 'INVALID' }> }
  | { step: 'QR_LOGIN_CONFIRM'; qrId: string; nonce: string }
  | { step: 'QR_LOGIN_DONE'; message: string }
  | { step: 'MERCHANT_READY'; verified: MerchantQrVerifyResult; qrToken: string }
  | { step: 'PAYMENT_READY'; payment: PaymentApprovalRecord; title?: string }
  | { step: 'P2P_READY'; recipient: string; fullName?: string }
  | { step: 'TRAVEL_TICKET_READY'; bookingCode: string; operator?: string; route?: string; departDate?: string }
  | { step: 'ERROR'; message: string }
