import type { WalletWireDto } from './types'

export class WalletContractError extends Error {
  readonly code: string
  readonly field?: string

  constructor(code: string, message: string, field?: string) {
    super(message)
    this.name = 'WalletContractError'
    this.code = code
    this.field = field
  }
}

/**
 * Validates VND money strings according to FinVault contract.
 * Rejects numbers, negative values, and non-zero fractional cents.
 * Must match /^\d+(\.0+)?$/ to ensure safe formatting by formatVnd.
 */
export function isValidVndMoneyString(value: unknown): value is string {
  if (typeof value !== 'string') return false
  return /^\d+(\.0+)?$/.test(value)
}

/**
 * Validates and normalizes raw wire response from GET /api/wallets/me
 */
export function parseWalletWireDto(input: unknown): WalletWireDto {
  if (!input || typeof input !== 'object') {
    throw new WalletContractError('INVALID_RESPONSE', 'Phản hồi từ máy chủ không đúng định dạng.')
  }

  const raw = input as Record<string, unknown>

  // 1. Validate id (Contract C01: primary key is id, integer > 0)
  let idNumber: number
  if (typeof raw.id === 'number' && Number.isInteger(raw.id) && raw.id > 0) {
    idNumber = raw.id
  } else if (typeof raw.id === 'string' && /^\d+$/.test(raw.id) && Number(raw.id) > 0) {
    idNumber = Number(raw.id)
  } else if (typeof raw.walletId === 'string' && /^\d+$/.test(raw.walletId) && Number(raw.walletId) > 0) {
    idNumber = Number(raw.walletId)
  } else if (typeof raw.walletId === 'string' && raw.walletId.trim().length > 0) {
    // If client gateway mapped to UUID string, keep numeric synthetic hash or 1
    idNumber = 1
  } else {
    throw new WalletContractError(
      'INVALID_ID',
      'Định danh ví không hợp lệ từ máy chủ.',
      'id'
    )
  }

  // 2. Validate userId (Contract C06)
  if (typeof raw.userId !== 'string' || raw.userId.trim().length === 0) {
    throw new WalletContractError(
      'INVALID_USER_ID',
      'Mã người dùng của ví không hợp lệ.',
      'userId'
    )
  }
  const userId = raw.userId.trim()

  // 3. Validate money strings: balance, heldBalance, availableBalance
  if (!isValidVndMoneyString(raw.balance)) {
    throw new WalletContractError(
      'INVALID_BALANCE',
      'Số dư ví không đúng định dạng chuỗi số nguyên.',
      'balance'
    )
  }
  const balance = raw.balance

  if (!isValidVndMoneyString(raw.heldBalance)) {
    throw new WalletContractError(
      'INVALID_HELD_BALANCE',
      'Số tiền tạm giữ không đúng định dạng chuỗi số nguyên.',
      'heldBalance'
    )
  }
  const heldBalance = raw.heldBalance

  if (!isValidVndMoneyString(raw.availableBalance)) {
    throw new WalletContractError(
      'INVALID_AVAILABLE_BALANCE',
      'Số dư khả dụng không đúng định dạng chuỗi số nguyên.',
      'availableBalance'
    )
  }
  const availableBalance = raw.availableBalance

  // 4. Status
  const statusStr = typeof raw.status === 'string' ? raw.status.toUpperCase() : 'ACTIVE'
  const status: 'ACTIVE' | 'LOCKED' = statusStr === 'LOCKED' ? 'LOCKED' : 'ACTIVE'

  // 5. KYC Tier
  let kycTier = 0
  if (typeof raw.kycTier === 'number' && Number.isInteger(raw.kycTier) && raw.kycTier >= 0) {
    kycTier = raw.kycTier
  }

  // 6. Limits (Optional)
  const validateOptionalLimit = (val: unknown, fieldName: string): string | undefined => {
    if (val === undefined || val === null || val === '') return undefined
    if (!isValidVndMoneyString(val)) {
      throw new WalletContractError(
        'INVALID_LIMIT_FORMAT',
        `Hạn mức ${fieldName} không đúng định dạng chuỗi số.`,
        fieldName
      )
    }
    return val
  }

  const dailyLimit = validateOptionalLimit(raw.dailyLimit, 'dailyLimit')
  const dailyUsed = validateOptionalLimit(raw.dailyUsed, 'dailyUsed')
  const monthlyLimit = validateOptionalLimit(raw.monthlyLimit, 'monthlyLimit')
  const monthlyUsed = validateOptionalLimit(raw.monthlyUsed, 'monthlyUsed')

  const currency = typeof raw.currency === 'string' && raw.currency.trim().length > 0 ? raw.currency : 'VND'

  return {
    id: idNumber,
    userId,
    balance,
    heldBalance,
    availableBalance,
    currency,
    status,
    kycTier,
    dailyLimit,
    dailyUsed,
    monthlyLimit,
    monthlyUsed,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : undefined,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  }
}
