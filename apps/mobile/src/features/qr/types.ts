export type WebLoginQr = { qrId: string; nonce: string; expiresAt: string }
export type QrScanResult = { kind: 'web-login'; payload: WebLoginQr } | { kind: 'merchant-payment'; rawPayload: string }
export type QrView = 'scan' | 'permission' | 'login-confirm' | 'merchant-confirm'
