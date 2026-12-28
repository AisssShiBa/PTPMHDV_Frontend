import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  claimVoucher,
  createAdminVoucher,
  getAdminVouchers,
  getAvailableVouchers,
  getMyVouchers,
  previewVoucher,
  updateAdminVoucherStatus
} from './voucher.api'
import type {
  AdminVouchersQueryParams,
  CreateAdminVoucherPayload,
  MyVouchersQueryParams,
  VoucherPreviewRequest,
  VoucherStatus
} from '../types/voucher.types'

export const voucherKeys = {
  all: ['vouchers'] as const,
  available: (paymentType?: string) => [...voucherKeys.all, 'available', paymentType ?? 'ALL'] as const,
  mine: (params?: MyVouchersQueryParams) =>
    [
      ...voucherKeys.all,
      'mine',
      params?.status ?? 'ALL',
      params?.paymentType ?? 'ALL',
      params?.amount ?? ''
    ] as const,
  preview: (payload: VoucherPreviewRequest) =>
    [...voucherKeys.all, 'preview', payload.voucherCode, payload.paymentType, payload.amount] as const,
  adminList: (params?: AdminVouchersQueryParams) =>
    [...voucherKeys.all, 'admin', params?.status ?? 'ALL', params?.search ?? ''] as const
}

export function useAvailableVouchers(paymentType?: string) {
  return useQuery({
    queryKey: voucherKeys.available(paymentType),
    queryFn: () => getAvailableVouchers(paymentType)
  })
}

export function useClaimVoucher() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (code: string) => claimVoucher(code),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [...voucherKeys.all, 'available'] })
      void queryClient.invalidateQueries({ queryKey: [...voucherKeys.all, 'mine'] })
    }
  })
}

export function useMyVouchers(params?: MyVouchersQueryParams, enabled = true) {
  return useQuery({
    queryKey: voucherKeys.mine(params),
    queryFn: () => getMyVouchers(params),
    enabled
  })
}

export function usePreviewVoucher() {
  return useMutation({
    mutationFn: (payload: VoucherPreviewRequest) => previewVoucher(payload)
  })
}

export function useAdminVouchers(params?: AdminVouchersQueryParams) {
  return useQuery({
    queryKey: voucherKeys.adminList(params),
    queryFn: () => getAdminVouchers(params)
  })
}

export function useCreateAdminVoucher() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateAdminVoucherPayload) => createAdminVoucher(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [...voucherKeys.all, 'admin'] })
      void queryClient.invalidateQueries({ queryKey: [...voucherKeys.all, 'available'] })
    }
  })
}

export function useUpdateAdminVoucherStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: VoucherStatus }) =>
      updateAdminVoucherStatus(id, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [...voucherKeys.all, 'admin'] })
      void queryClient.invalidateQueries({ queryKey: [...voucherKeys.all, 'available'] })
    }
  })
}
