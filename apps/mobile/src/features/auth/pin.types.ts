export type PinStatus = { hasPin: boolean; isLocked: boolean; remainingLockSeconds: number }
export type PinView = 'setup' | 'change' | 'verify' | 'devices'
export type PinOrigin = 'payment' | 'cashout' | 'telco' | 'bill' | 'qr'
export type SetupPinPayload = { pin: string; confirmPin: string }
export type ChangePinPayload = { oldPin: string; newPin: string; confirmNewPin: string }
