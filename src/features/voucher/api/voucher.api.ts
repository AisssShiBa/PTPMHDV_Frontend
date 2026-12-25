import { api } from '@/lib/axios'
import { unwrap, type ApiResponse } from '@/lib/apiResponse'
import type {
  AdminVoucher,
  AdminVouchersQueryParams,
  AvailableVoucher,
  CreateAdminVoucherPayload,
  MyVouchersQueryParams,
  UserVoucher,
  Voucher,
  VoucherPreviewRequest,
  VoucherPreviewResponse,
  VoucherStatus
} from '../types/voucher.types'

export async function getAvailableVouchers(paymentType?: string): Promise<AvailableVoucher[]> {
  const { data } = await api.get<ApiResponse<AvailableVoucher[]>>('/vouchers', {
    params: paymentType ? { paymentType } : undefined
  })
  return unwrap(data)
}

export async function claimVoucher(code: string): Promise<UserVoucher> {
  const { data } = await api.post<ApiResponse<UserVoucher>>(
    `/vouchers/${encodeURIComponent(code.trim().toUpperCase())}/claim`
  )
  return unwrap(data)
}

export async function getMyVouchers(params?: MyVouchersQueryParams): Promise<UserVoucher[]> {
  const { data } = await api.get<ApiResponse<UserVoucher[]>>('/vouchers/me', {
    params: params
      ? {
          ...(params.status ? { status: params.status } : {}),
          ...(params.paymentType ? { paymentType: params.paymentType } : {}),
          ...(params.amount ? { amount: params.amount } : {})
        }
      : undefined
  })
  return unwrap(data)
}

export async function previewVoucher(
  payload: VoucherPreviewRequest
): Promise<VoucherPreviewResponse> {
  const { data } = await api.post<ApiResponse<VoucherPreviewResponse>>('/vouchers/preview', payload)
  return unwrap(data)
}

export async function getAdminVouchers(params?: AdminVouchersQueryParams): Promise<AdminVoucher[]> {
  const { data } = await api.get<ApiResponse<AdminVoucher[]>>('/admin/vouchers', {
    params: params
      ? {
          ...(params.status ? { status: params.status } : {}),
          ...(params.search?.trim() ? { search: params.search.trim() } : {})
        }
      : undefined
  })
  return unwrap(data)
}

export async function createAdminVoucher(
  payload: CreateAdminVoucherPayload
): Promise<AdminVoucher> {
  const { data } = await api.post<ApiResponse<AdminVoucher>>('/admin/vouchers', payload)
  return unwrap(data)
}

export async function updateAdminVoucherStatus(
  id: string,
  status: VoucherStatus
): Promise<Voucher> {
  const { data } = await api.patch<ApiResponse<Voucher>>(
    `/admin/vouchers/${encodeURIComponent(id)}/status`,
    { status }
  )
  return unwrap(data)
}
