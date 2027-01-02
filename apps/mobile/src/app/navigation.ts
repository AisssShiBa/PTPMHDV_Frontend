import type { NavigatorScreenParams } from '@react-navigation/native'
import { createContext, useContext, type Dispatch, type SetStateAction } from 'react'
import type { PinOrigin, PinView } from '../features/auth'
import type { WalletView } from '../features/wallet'
import type { PaymentView } from '../features/payment'
import type { FundingView } from '../features/funding'
import type { ProfileView } from '../features/profile'
import type { NotificationsView } from '../features/notifications'
import type { UtilitiesView } from '../features/utilities'
import type { QrView } from '../features/qr'
import type { MerchantView } from '../features/merchant'
import type { VouchersView } from '../features/voucher'

export type FeatureRoute =
  | { feature: 'auth'; view: PinView; origin?: PinOrigin }
  | { feature: 'wallet'; view: WalletView; recordId?: string }
  | { feature: 'payment'; view: PaymentView; origin?: 'merchant'; recipient?: string }
  | { feature: 'funding'; view: FundingView }
  | { feature: 'profile'; view: ProfileView }
  | { feature: 'notifications'; view: NotificationsView }
  | { feature: 'utilities'; view: UtilitiesView; origin?: 'telco' | 'bill'; orderId?: string }
  | { feature: 'travel'; view: 'bus' | 'flight' }
  | { feature: 'qr'; view: QrView }
  | { feature: 'merchant'; view: MerchantView }
  | { feature: 'voucher'; view: VouchersView }

export type MobileTabParams = {
  Wallet: undefined
  History: undefined
  Scan: undefined
  Account: undefined
}

// Route params contain navigation context only, never PIN/password/token/callbacks.
export type MobileStackParams = {
  MainTabs: NavigatorScreenParams<MobileTabParams> | undefined
  Feature: FeatureRoute
  Devices: undefined
  ManagePin: undefined
}

export type PreviewStackParams = Omit<MobileStackParams, 'ManagePin' | 'Devices'> & {
  Catalog: undefined
}

// This draft belongs to the signed-in account. Never persist it or include it in route params.
export type MobileFlowDraft = {
  amount: string
  destinationUserId?: string
  note?: string
  origin?: PinOrigin
  intentId?: string
  idempotencyKey?: string
  paymentId?: string
  orderId?: string
  topupId?: string
  cashoutId?: string
}

export const MobileFlowContext = createContext<{
  draft: MobileFlowDraft | null
  setDraft: Dispatch<SetStateAction<MobileFlowDraft | null>>
} | null>(null)

export function useMobileFlow() {
  const flow = useContext(MobileFlowContext)
  if (!flow) throw new Error('Mobile flow requires an authenticated navigator')
  return flow
}

export const mobileTabs = {
  Wallet: 'Ví',
  History: 'Lịch sử',
  Scan: 'Quét',
  Account: 'Tôi',
} as const satisfies Record<keyof MobileTabParams, string>

export function resolveStartMode(development: boolean, configured?: string): 'preview' | 'auth' {
  return development && configured !== 'auth' ? 'preview' : 'auth'
}

export function nextPreviewStep(current: FeatureRoute): { label: string; route: FeatureRoute } | null {
  if (current.feature === 'payment') {
    if (current.view === 'transfer') return { label: 'Xem báo giá mẫu', route: { feature: 'payment', view: 'quote' } }
    if (current.view === 'quote' || current.view === 'confirm') {
      return { label: 'Xem bước PIN mẫu', route: { feature: 'auth', view: 'verify', origin: 'payment' } }
    }
    if (current.view === 'result') return { label: 'Xem lịch sử mẫu', route: { feature: 'wallet', view: 'history' } }
  }
  if (current.feature === 'auth' && current.view === 'verify') {
    const route: FeatureRoute = current.origin === 'cashout'
      ? { feature: 'funding', view: 'cashout-result' }
      : current.origin === 'telco' || current.origin === 'bill'
        ? { feature: 'utilities', view: 'result', origin: current.origin }
        : current.origin === 'qr' ? { feature: 'payment', view: 'result', origin: 'merchant' }
          : { feature: 'payment', view: 'result' }
    return { label: 'Xem kết quả mẫu (không xác thực PIN)', route }
  }
  if (current.feature === 'funding') {
    if (current.view === 'topup') return { label: 'Xem kết quả nạp mẫu', route: { feature: 'funding', view: 'topup-result' } }
    if (current.view === 'cashout') return { label: 'Xem bước PIN mẫu', route: { feature: 'auth', view: 'verify', origin: 'cashout' } }
  }
  if (current.feature === 'utilities' && current.view !== 'result') {
    return { label: 'Xem bước PIN mẫu', route: { feature: 'auth', view: 'verify', origin: current.view === 'phone' ? 'telco' : 'bill' } }
  }
  if (current.feature === 'qr' && current.view === 'merchant-confirm') {
    return { label: 'Xem PIN thanh toán QR mẫu', route: { feature: 'auth', view: 'verify', origin: 'qr' } }
  }
  return null
}
