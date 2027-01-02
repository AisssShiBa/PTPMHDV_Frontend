import type {
  CashOutRecord,
  CashOutStatus,
  CreateCashOutInput,
  CreateTopupResponse,
  PinVerifyResponse,
  TopupRecord,
  TopupStatus
} from '@finvault/api-client'

export type {
  CashOutRecord,
  CashOutStatus,
  CreateCashOutInput,
  CreateTopupResponse,
  PinVerifyResponse,
  TopupRecord,
  TopupStatus
}

export type FundingSnapshot = {
  topup: { id: string; amount: string; code: string; status: TopupStatus; expiresAt: string }
  cashout: { id: string; amount: string; destination: string | null; status: CashOutStatus; failureReason: string | null }
}
export type FundingView = 'topup' | 'topup-result' | 'cashout' | 'cashout-result'

export type TopupPhase =
  | 'IDLE'
  | 'CREATING'
  | 'REDIRECTING'
  | 'POLLING'
  | 'TERMINAL'
  | 'UNKNOWN'
  | 'ERROR'

export type CashOutPhase =
  | 'IDLE'
  | 'CREATING'
  | 'READY_TO_CONFIRM'
  | 'CONFIRMING'
  | 'POLLING'
  | 'TERMINAL'
  | 'UNKNOWN'
  | 'ERROR'

export type TopupProvider = 'vnpay' | 'payos'

export interface TopupApiPort {
  createTopup(
    amount: string,
    idempotencyKey: string,
    signal?: AbortSignal,
    provider?: TopupProvider
  ): Promise<CreateTopupResponse>
  getTopup(id: string, signal?: AbortSignal): Promise<TopupRecord>
  listTopups?(signal?: AbortSignal): Promise<TopupRecord[]>
}

export interface CashOutApiPort {
  createCashOut(input: CreateCashOutInput, idempotencyKey: string, signal?: AbortSignal): Promise<CashOutRecord>
  confirmCashOut(id: string, transactionToken: string, signal?: AbortSignal): Promise<CashOutRecord>
  getCashOut(id: string, signal?: AbortSignal): Promise<CashOutRecord>
  verifyPin?(payload: { pin: string; paymentId: string; amount: string }): Promise<PinVerifyResponse>
}

export interface CashOutPinRequest {
  paymentId: string
  amount: string
}

export interface ExternalBrowserPort {
  openUrl(url: string): Promise<void>
}

export interface AppForegroundPort {
  isForeground(): boolean
  subscribe(listener: (foreground: boolean) => void): () => void
}

export interface TopupCorrelation {
  topupId?: string
  vnpTxnRef?: string
}
