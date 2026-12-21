import { api } from '../../lib/api'

export type AdminDashboardStats = {
  totalUsers?: number
  pendingKyc?: number
  pendingTopups?: number
  pendingMerchants?: number
  totalTransactions?: number
  totalVolume?: number | string
  [key: string]: unknown
}

export type AdminKycItem = {
  userId: string
  fullName?: string
  email?: string
  phone?: string
  status: string
  tier?: number
  submittedAt?: string
}

export type AdminMerchantItem = {
  id: string
  businessName: string
  businessType?: string
  status: string
  ownerId?: string
  createdAt?: string
}

export type AdminTopupItem = {
  id: string
  userId?: string
  amount: number | string
  status: string
  method?: string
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

export const mobileAdminApi = {
  async getDashboardStats(): Promise<AdminDashboardStats> {
    const res = await api.http.get<ApiEnvelope<AdminDashboardStats>>('/admin/dashboard')
    return unwrap(res.data)
  },

  async getKycList(status?: string): Promise<{ items: AdminKycItem[] }> {
    const res = await api.http.get<ApiEnvelope<{ items?: AdminKycItem[]; content?: AdminKycItem[] }>>('/admin/kyc', {
      params: { page: 1, limit: 20, status: status || undefined },
    })
    const data = unwrap(res.data)
    return { items: data.items ?? data.content ?? [] }
  },

  async reviewKyc(userId: string, status: 'APPROVED' | 'REJECTED', detail?: string): Promise<void> {
    const res = await api.http.post<ApiEnvelope<unknown>>(
      `/admin/kyc/${encodeURIComponent(userId)}/review`,
      detail?.trim() ? { status, detail: detail.trim() } : { status },
    )
    unwrap(res.data)
  },

  async getMerchantList(status?: string): Promise<{ items: AdminMerchantItem[] }> {
    const res = await api.http.get<ApiEnvelope<{ items?: AdminMerchantItem[]; content?: AdminMerchantItem[] }>>(
      '/admin/merchants',
      { params: { page: 1, limit: 20, status: status || undefined } },
    )
    const data = unwrap(res.data)
    return { items: data.items ?? data.content ?? [] }
  },

  async reviewMerchant(merchantId: string, status: 'APPROVED' | 'REJECTED', detail?: string): Promise<void> {
    const res = await api.http.post<ApiEnvelope<unknown>>(
      `/admin/merchants/${encodeURIComponent(merchantId)}/review`,
      detail?.trim() ? { status, detail: detail.trim() } : { status },
    )
    unwrap(res.data)
  },

  async getTopups(status?: string): Promise<AdminTopupItem[]> {
    const res = await api.http.get<ApiEnvelope<AdminTopupItem[]>>('/payments/admin/topups', {
      params: { status: status || undefined },
    })
    return unwrap(res.data)
  },

  async approveTopup(id: string): Promise<void> {
    const res = await api.http.post<ApiEnvelope<unknown>>(`/payments/admin/topups/${encodeURIComponent(id)}/approve`)
    unwrap(res.data)
  },

  async rejectTopup(id: string, reason: string): Promise<void> {
    const res = await api.http.post<ApiEnvelope<unknown>>(`/payments/admin/topups/${encodeURIComponent(id)}/reject`, {
      reason: reason.trim() || 'Từ chối bởi Admin',
    })
    unwrap(res.data)
  },
}
