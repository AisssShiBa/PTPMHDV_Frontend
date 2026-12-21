import { api } from '../../lib/api'

export type MerchantRecord = {
  id: string
  ownerId: string
  businessName: string
  businessType?: string
  taxCode?: string
  address?: string
  callbackUrl?: string
  status: string
  createdAt?: string
}

export type MerchantRegisterInput = {
  businessName: string
  businessType: string
  taxCode?: string
  address?: string
  callbackUrl?: string
}

export type MerchantWallet = {
  merchantId: string
  balance: number | string
  currency: string
}

export type Outlet = {
  id: string
  merchantId: string
  name: string
  code: string
  address?: string
  status?: string
}

export type OutletQr = {
  merchantId: string
  outletId: string
  outletCode: string
  qrPayload?: string
  qrString?: string
}

export type CreatedApiKey = {
  keyId: string
  key: string
  createdAt?: string
}

type ApiEnvelope<T> = {
  success: boolean
  data: T
  message?: string
  error?: { message?: string }
}

function unwrap<T>(body: ApiEnvelope<T>): T {
  if (!body.success) {
    throw new Error(body.error?.message || body.message || 'Yêu cầu thất bại')
  }
  return body.data
}

export const mobileMerchantApi = {
  async getMyMerchant(): Promise<MerchantRecord | null> {
    const res = await api.http.get<ApiEnvelope<MerchantRecord | null>>('/merchants/me')
    return unwrap(res.data)
  },

  async registerMerchant(input: MerchantRegisterInput): Promise<MerchantRecord> {
    const res = await api.http.post<ApiEnvelope<MerchantRecord>>('/merchants/register', input)
    return unwrap(res.data)
  },

  async getWallet(merchantId: string): Promise<MerchantWallet> {
    const res = await api.http.get<ApiEnvelope<MerchantWallet>>(`/merchants/${encodeURIComponent(merchantId)}/wallet`)
    return unwrap(res.data)
  },

  async listOutlets(merchantId: string, page = 1): Promise<{ content: Outlet[] }> {
    const res = await api.http.get<ApiEnvelope<{ content: Outlet[] }>>(
      `/merchants/${encodeURIComponent(merchantId)}/outlets`,
      { params: { page, limit: 20 } },
    )
    return unwrap(res.data)
  },

  async createOutlet(merchantId: string, input: { name: string; code: string; address?: string }): Promise<Outlet> {
    const res = await api.http.post<ApiEnvelope<Outlet>>(
      `/merchants/${encodeURIComponent(merchantId)}/outlets`,
      input,
    )
    return unwrap(res.data)
  },

  async getOutletQr(merchantId: string, outletId: string): Promise<OutletQr> {
    const res = await api.http.get<ApiEnvelope<OutletQr>>(
      `/merchants/${encodeURIComponent(merchantId)}/outlets/${encodeURIComponent(outletId)}/qr`,
    )
    return unwrap(res.data)
  },

  async createApiKey(merchantId: string): Promise<CreatedApiKey> {
    const res = await api.http.post<ApiEnvelope<CreatedApiKey>>(
      `/merchants/${encodeURIComponent(merchantId)}/api-keys`,
      {},
    )
    return unwrap(res.data)
  },
}
