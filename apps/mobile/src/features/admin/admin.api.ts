import { isAxiosError } from 'axios'
import { api } from '../../lib/api'

export type AdminAuditActivity = {
  id: string
  adminId: string
  action: string
  targetId: string | null
  detail: string | null
  createdAt: string
}

export type AdminDashboardStats = {
  users: {
    total: number
    kycBreakdown: {
      none: number
      pending: number
      approved: number
      rejected: number
    }
  }
  merchants: {
    total: number
    statusBreakdown: {
      pending: number
      approved: number
      rejected: number
    }
  }
  audits: {
    totalLogs: number
    todayActionsCount: number
    recentActivities: AdminAuditActivity[]
  }
}

export type AdminKycItem = {
  id?: string
  authUserId?: string
  userId?: string
  fullName?: string | null
  email?: string
  phone?: string | null
  kycStatus?: string
  status?: string
  kycTier?: number
  tier?: number
  tier2RequestStatus?: string | null
  tier2RequestReason?: string | null
  createdAt?: string
}

export type AdminMerchantItem = {
  id: string
  businessName: string
  taxId?: string | null
  bankAccount?: string | null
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

export type AdminVoucherItem = {
  id: string
  code: string
  title: string
  discountType: 'FIXED' | 'PERCENT'
  discountValue: string
  maxDiscountAmount?: string | null
  minOrderAmount: string
  totalQuota: number
  usedCount: number
  status: 'ACTIVE' | 'PAUSED' | string
  endAt: string
}

export type CreateAdminVoucherInput = {
  code: string
  title: string
  discountType: 'FIXED' | 'PERCENT'
  discountValue: string
  maxDiscountAmount?: string | null
  minOrderAmount?: string
  applicableTypes?: string[]
  totalQuota: number
  perUserLimit?: number
  startAt: string
  endAt: string
}

export type AdminReconciliationReport = {
  id: number
  mode?: string
  status: string
  totalWallets?: number
  anomalyCount?: number
  createdAt: string
}

type ApiEnvelope<T> = {
  success: boolean
  data: T
  message?: string
  error?: { code?: string; message?: string }
}

export function extractAdminError(err: unknown, fallback: string): string {
  if (isAxiosError(err)) {
    const status = err.response?.status
    const body = err.response?.data as { message?: string; error?: { code?: string; message?: string } } | undefined
    const code = body?.error?.code
    const msg = body?.error?.message || body?.message || err.message
    const prefix = [status ? `HTTP ${status}` : null, code].filter(Boolean).join(' • ')
    return prefix ? `${prefix}: ${msg}` : msg
  }
  return err instanceof Error ? err.message : fallback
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

  async getKycList(status?: string, tier2RequestStatus?: string): Promise<{ items: AdminKycItem[] }> {
    const res = await api.http.get<ApiEnvelope<{ items?: AdminKycItem[]; content?: AdminKycItem[] }>>('/admin/kyc', {
      params: {
        page: 1,
        limit: 20,
        status: status || undefined,
        tier2RequestStatus: tier2RequestStatus || undefined,
      },
    })
    const data = unwrap(res.data)
    return { items: data.content ?? data.items ?? [] }
  },

  async reviewKyc(userId: string, status: 'APPROVED' | 'REJECTED', detail?: string): Promise<void> {
    const res = await api.http.post<ApiEnvelope<unknown>>(
      `/admin/kyc/${encodeURIComponent(userId)}/review`,
      detail?.trim() ? { status, detail: detail.trim() } : { status },
    )
    unwrap(res.data)
  },

  async changeKycTier(userId: string, tier: 1 | 2, reason: string): Promise<void> {
    const res = await api.http.patch<ApiEnvelope<unknown>>(
      `/admin/kyc/${encodeURIComponent(userId)}/tier`,
      { tier, reason: reason.trim() },
    )
    unwrap(res.data)
  },

  async getMerchantList(status?: string): Promise<{ items: AdminMerchantItem[] }> {
    const res = await api.http.get<ApiEnvelope<{ items?: AdminMerchantItem[]; content?: AdminMerchantItem[] }>>(
      '/admin/merchants',
      { params: { page: 1, limit: 20, status: status || undefined } },
    )
    const data = unwrap(res.data)
    return { items: data.content ?? data.items ?? [] }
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

  async getVouchers(status?: string): Promise<AdminVoucherItem[]> {
    const res = await api.http.get<ApiEnvelope<AdminVoucherItem[]>>('/admin/vouchers', {
      params: { status: status || undefined },
    })
    return unwrap(res.data)
  },

  async createVoucher(payload: CreateAdminVoucherInput): Promise<AdminVoucherItem> {
    const res = await api.http.post<ApiEnvelope<AdminVoucherItem>>('/admin/vouchers', payload)
    return unwrap(res.data)
  },

  async updateVoucherStatus(id: string, status: 'ACTIVE' | 'PAUSED'): Promise<AdminVoucherItem> {
    const res = await api.http.patch<ApiEnvelope<AdminVoucherItem>>(
      `/admin/vouchers/${encodeURIComponent(id)}/status`,
      { status },
    )
    return unwrap(res.data)
  },

  async getReconciliationReports(): Promise<AdminReconciliationReport[]> {
    const res = await api.http.get<
      ApiEnvelope<{ items?: AdminReconciliationReport[]; content?: AdminReconciliationReport[] } | AdminReconciliationReport[]>
    >('/admin/reconciliation/reports', { params: { page: 1, limit: 10 } })
    const data = unwrap(res.data)
    if (Array.isArray(data)) return data
    return data.items ?? data.content ?? []
  },

  async runReconciliation(mode: 'quick' | 'full'): Promise<AdminReconciliationReport> {
    const res = await api.http.post<ApiEnvelope<AdminReconciliationReport>>('/admin/reconciliation/run', null, {
      params: { mode },
    })
    return unwrap(res.data)
  },
}
