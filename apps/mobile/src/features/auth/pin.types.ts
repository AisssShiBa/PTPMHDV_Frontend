export type { PinStatusResponse as PinStatus } from '@finvault/api-client'
export type PinView = 'setup' | 'change' | 'verify' | 'devices'
export type PinOrigin = 'payment' | 'cashout' | 'telco' | 'bill' | 'qr'
export type SetupPinPayload = { pin: string; confirmPin: string }
export type ChangePinPayload = { oldPin: string; newPin: string; confirmNewPin: string }

export type TransactionPinRequest = {
  origin: PinOrigin
  // Use the server's checkout ID, or cashout.id for the cash-out flow.
  paymentId: string
  amount: string
  recipientLabel?: string
}

export type TransactionPinAuthorization = {
  paymentId: string
  amount: string
  transactionToken: string
  expiresAt: number
}

export type PinFlowError = { code: string; message: string }

export type TransactionPinProps = {
  request: TransactionPinRequest
  // The caller sends the token once via X-Transaction-Token and owns reconciliation.
  onSuccess: (authorization: TransactionPinAuthorization) => void
  onError?: (error: PinFlowError) => void
  onCancel: () => void
}
