import { ApiError } from '@finvault/api-client'
import { errorMessage as formatApiError } from '../../lib/errors'
import { formatVnd } from '../../lib/money'
import { parseWalletWireDto, WalletContractError } from './wallet.schema'
import type {
  WalletDisplayRow,
  WalletLimitSummary,
  WalletOverviewData,
  WalletOverviewState,
  WalletWireDto,
} from './types'

export function describeWalletError(error: unknown): string {
  if (error instanceof WalletContractError) {
    return error.message
  }
  if (error instanceof ApiError) {
    if (error.code === 'WALLET_NOT_FOUND' || error.status === 404) {
      return 'Tài khoản chưa có ví hoạt động.'
    }
    if (error.code === 'WALLET_LOCKED') {
      return 'Ví của bạn đang bị khóa. Vui lòng liên hệ hỗ trợ.'
    }
    if (error.code === 'SESSION_CHANGED') {
      return 'Tài khoản đã thay đổi. Vui lòng thử lại.'
    }
    return formatApiError(error)
  }
  return formatApiError(error)
}

function parseBigIntAmount(value: string): bigint {
  const intPart = value.split('.')[0].replace(/^0+(?=\d)/, '') || '0'
  return BigInt(intPart)
}

/**
 * Maps raw backend DTO to clean UI domain model (Contract C01).
 * Single place where id is mapped to walletId.
 */
export function adaptWalletOverview(dto: WalletWireDto): WalletOverviewData {
  let limits: WalletLimitSummary

  if (dto.dailyLimit) {
    const dailyLimitBig = parseBigIntAmount(dto.dailyLimit)
    const dailyUsedBig = dto.dailyUsed ? parseBigIntAmount(dto.dailyUsed) : 0n
    const dailyRemainingBig = dailyLimitBig > dailyUsedBig ? dailyLimitBig - dailyUsedBig : 0n

    let monthlyRemaining: string | null = null
    if (dto.monthlyLimit) {
      const monthlyLimitBig = parseBigIntAmount(dto.monthlyLimit)
      const monthlyUsedBig = dto.monthlyUsed ? parseBigIntAmount(dto.monthlyUsed) : 0n
      monthlyRemaining = (monthlyLimitBig > monthlyUsedBig ? monthlyLimitBig - monthlyUsedBig : 0n).toString()
    }

    limits = {
      dailyLimit: dto.dailyLimit,
      dailyUsed: dto.dailyUsed ?? '0',
      dailyRemaining: dailyRemainingBig.toString(),
      monthlyLimit: dto.monthlyLimit ?? null,
      monthlyUsed: dto.monthlyUsed ?? null,
      monthlyRemaining,
    }
  } else {
    limits = {
      dailyLimit: null,
      dailyUsed: null,
      dailyRemaining: null,
      monthlyLimit: null,
      monthlyUsed: null,
      monthlyRemaining: null,
    }
  }

  return {
    walletId: String(dto.id),
    userId: dto.userId,
    balance: dto.balance,
    heldBalance: dto.heldBalance,
    availableBalance: dto.availableBalance,
    currency: dto.currency,
    status: dto.status === 'LOCKED' ? 'LOCKED' : 'ACTIVE',
    kycTier: dto.kycTier,
    limits,
    updatedAt: dto.updatedAt,
  }
}

/**
 * Pure state reducer used for isolated testing of all 4 UI states
 */
export function computeWalletOverviewState(
  dto: WalletWireDto | null,
  error: unknown | null,
  loading: boolean
): WalletOverviewState {
  if (loading) {
    return {
      status: 'loading',
      data: null,
      errorMessage: '',
      displayRows: [],
    }
  }

  if (error) {
    if (error instanceof ApiError && (error.code === 'WALLET_NOT_FOUND' || error.status === 404)) {
      return {
        status: 'empty',
        data: null,
        errorMessage: 'Tài khoản chưa có ví hoạt động.',
        displayRows: [],
      }
    }
    return {
      status: 'error',
      data: null,
      errorMessage: describeWalletError(error),
      displayRows: [],
    }
  }

  if (!dto) {
    return {
      status: 'empty',
      data: null,
      errorMessage: 'Chưa có thông tin ví.',
      displayRows: [],
    }
  }

  const data = adaptWalletOverview(dto)
  const rows: WalletDisplayRow[] = [
    { label: 'Số dư khả dụng', value: formatVnd(data.availableBalance) },
    { label: 'Tiền đang giữ', value: formatVnd(data.heldBalance) },
    { label: 'Tổng số dư', value: formatVnd(data.balance) },
    { label: 'KYC', value: `Cấp ${data.kycTier}` },
  ]

  if (data.limits.dailyLimit) {
    rows.push({
      label: 'Hạn mức ngày',
      value: `${formatVnd(data.limits.dailyUsed ?? '0')} / ${formatVnd(data.limits.dailyLimit)}`,
    })
  } else {
    rows.push({
      label: 'Hạn mức ngày',
      value: 'Chưa cấu hình hạn mức',
    })
  }

  return {
    status: 'success',
    data,
    errorMessage: '',
    displayRows: rows,
  }
}

/**
 * Calls backend GET /api/wallets/me with safe D02 fallback and C06 owner verification
 */
export async function fetchMyWalletOverview(
  expectedOwnerId: string,
  signal?: AbortSignal,
  customApi?: any
): Promise<WalletOverviewData> {
  let raw: unknown

  try {
    const api = customApi ?? (await import('../../lib/api')).api
    if (api.wallet && typeof api.wallet.getMe === 'function') {
      raw = await (api.wallet.getMe as unknown as (signal?: AbortSignal) => Promise<unknown>)(signal)
    } else {
      const res = await (api as any).http.get('/wallets/me', { signal })
      raw = res?.data?.data ?? res?.data
    }
  } catch (err: unknown) {
    throw err
  }

  const dto = parseWalletWireDto(raw)

  // Contract C06: Validate owner matches currently authenticated user
  if (dto.userId !== expectedOwnerId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Tài khoản đã thay đổi. Vui lòng thử lại.')
  }

  return adaptWalletOverview(dto)
}
