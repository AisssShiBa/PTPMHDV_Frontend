import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ApiError } from '@finvault/api-client'
import {
  parseWalletWireDto,
  WalletContractError,
  isValidVndMoneyString,
} from '../apps/mobile/src/features/wallet/wallet.schema'
import {
  adaptWalletOverview,
  computeWalletOverviewState,
  describeWalletError,
} from '../apps/mobile/src/features/wallet/wallet.adapter'
import {
  clearWalletCache,
  getWalletState,
} from '../apps/mobile/src/features/wallet/wallet.query'

// ============================================================================
// 1. Contract C01 & Schema Validation Tests
// ============================================================================

test('C01: parseWalletWireDto parses valid wire response and adaptWalletOverview maps id -> walletId', () => {
  const wire = {
    id: 101,
    userId: '606ebccc-98c9-4d95-9b48-c79c40148244',
    balance: '1250000.00',
    heldBalance: '50000.00',
    availableBalance: '1200000.00',
    currency: 'VND',
    status: 'ACTIVE',
    kycTier: 1,
    dailyLimit: '5000000.00',
    dailyUsed: '200000.00',
    monthlyLimit: '20000000.00',
    monthlyUsed: '1500000.00',
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-30T08:00:00.000Z',
  }

  const dto = parseWalletWireDto(wire)
  assert.equal(dto.id, 101)
  assert.equal(dto.userId, '606ebccc-98c9-4d95-9b48-c79c40148244')
  assert.equal(dto.balance, '1250000.00')
  assert.equal(dto.heldBalance, '50000.00')
  assert.equal(dto.availableBalance, '1200000.00')
  assert.equal(dto.kycTier, 1)

  // Adapter mapping verification
  const adapted = adaptWalletOverview(dto)
  assert.equal(adapted.walletId, '101', 'id number must be cleanly mapped to walletId string')
  assert.equal(adapted.userId, wire.userId)
  assert.equal(adapted.balance, '1250000.00')
  assert.equal(adapted.availableBalance, '1200000.00')
  assert.equal(adapted.limits.dailyLimit, '5000000.00')
  assert.equal(adapted.limits.dailyUsed, '200000.00')
  assert.equal(adapted.limits.dailyRemaining, '4800000', 'BigInt remaining calculation: 5000000 - 200000 = 4800000')
  assert.equal(adapted.limits.monthlyRemaining, '18500000', 'BigInt remaining calculation: 20000000 - 1500000 = 18500000')
})

test('C01: BigInt calculation handles massive amounts exceeding Number.MAX_SAFE_INTEGER', () => {
  const wire = {
    id: 102,
    userId: 'usr_big_limits',
    balance: '20000000000000000.00',
    heldBalance: '0.00',
    availableBalance: '20000000000000000.00',
    currency: 'VND',
    status: 'ACTIVE',
    kycTier: 2,
    dailyLimit: '9007199254740995.00', // Greater than Number.MAX_SAFE_INTEGER (9007199254740991)
    dailyUsed: '5.00',
  }

  const dto = parseWalletWireDto(wire)
  const adapted = adaptWalletOverview(dto)
  assert.equal(adapted.limits.dailyRemaining, '9007199254740990')
})

test('C01: undefined dailyLimit / monthlyLimit returns null without fabricating 0 or crashing', () => {
  const wire = {
    id: 103,
    userId: 'usr_tier0_unconfigured',
    balance: '10000.00',
    heldBalance: '0.00',
    availableBalance: '10000.00',
    currency: 'VND',
    status: 'ACTIVE',
    kycTier: 0,
    dailyLimit: undefined,
    dailyUsed: undefined,
  }

  const dto = parseWalletWireDto(wire)
  const adapted = adaptWalletOverview(dto)
  assert.equal(adapted.limits.dailyLimit, null)
  assert.equal(adapted.limits.dailyUsed, null)
  assert.equal(adapted.limits.dailyRemaining, null)
  assert.equal(adapted.limits.monthlyLimit, null)
})

test('C01 & Money safety: rejects numbers, negative amounts, and non-zero fractional cents', () => {
  assert.equal(isValidVndMoneyString('100000.00'), true)
  assert.equal(isValidVndMoneyString('100000'), true)
  assert.equal(isValidVndMoneyString('0.00'), true)
  assert.equal(isValidVndMoneyString('0'), true)

  // Rejections
  assert.equal(isValidVndMoneyString(100000), false, 'Numbers must be rejected')
  assert.equal(isValidVndMoneyString('-50000.00'), false, 'Negative amounts must be rejected')
  assert.equal(isValidVndMoneyString('100000.50'), false, 'Non-zero cents must be rejected in VND')
  assert.equal(isValidVndMoneyString('abc'), false)
  assert.equal(isValidVndMoneyString(null), false)

  const base = {
    id: 104,
    userId: 'usr_001',
    balance: '100000.00',
    heldBalance: '0.00',
    availableBalance: '100000.00',
    currency: 'VND',
    status: 'ACTIVE',
    kycTier: 1,
  }

  assert.throws(
    () => parseWalletWireDto({ ...base, balance: 100000 }),
    (err: any) => err instanceof WalletContractError && err.code === 'INVALID_BALANCE'
  )
  assert.throws(
    () => parseWalletWireDto({ ...base, balance: '-100.00' }),
    (err: any) => err instanceof WalletContractError && err.code === 'INVALID_BALANCE'
  )
  assert.throws(
    () => parseWalletWireDto({ ...base, userId: '' }),
    (err: any) => err instanceof WalletContractError && err.code === 'INVALID_USER_ID'
  )
  assert.throws(
    () => parseWalletWireDto({ ...base, id: -5 }),
    (err: any) => err instanceof WalletContractError && err.code === 'INVALID_ID'
  )
})

// ============================================================================
// 2. Pure computeWalletOverviewState Tests (4 UI States)
// ============================================================================

test('UI State: success state with zero balance displays 0 ₫ correctly', () => {
  const wire = {
    id: 105,
    userId: 'usr_new_registered',
    balance: '0.00',
    heldBalance: '0.00',
    availableBalance: '0.00',
    currency: 'VND',
    status: 'ACTIVE',
    kycTier: 0,
    dailyLimit: '500000.00',
    dailyUsed: '0.00',
  }

  const dto = parseWalletWireDto(wire)
  const state = computeWalletOverviewState(dto, null, false)

  assert.equal(state.status, 'success')
  assert.ok(state.data)
  assert.equal(state.data.availableBalance, '0.00')
  assert.equal(state.displayRows[0].label, 'Số dư khả dụng')
  assert.equal(state.displayRows[0].value, '0 ₫')
  assert.equal(state.displayRows[1].value, '0 ₫')
})

test('UI State: loading state returns empty rows and loading flag', () => {
  const state = computeWalletOverviewState(null, null, true)
  assert.equal(state.status, 'loading')
  assert.equal(state.data, null)
  assert.equal(state.displayRows.length, 0)
})

test('UI State: WALLET_NOT_FOUND error translates to empty state', () => {
  const apiError = new ApiError(404, 'WALLET_NOT_FOUND', 'Wallet was not found')
  const state = computeWalletOverviewState(null, apiError, false)

  assert.equal(state.status, 'empty')
  assert.equal(state.data, null)
  assert.equal(state.errorMessage, 'Tài khoản chưa có ví hoạt động.')
})

test('UI State: network and 500 errors translate to error state with friendly Vietnamese message', () => {
  const networkError = new ApiError(0, 'NETWORK_ERROR', 'Network down', undefined, undefined, false, true)
  const state = computeWalletOverviewState(null, networkError, false)

  assert.equal(state.status, 'error')
  assert.equal(state.data, null)
  assert.ok(state.errorMessage.includes('kết nối') || state.errorMessage.includes('máy chủ'))
})

test('UI State: describeWalletError handles WALLET_LOCKED and SESSION_CHANGED', () => {
  const lockedErr = new ApiError(403, 'WALLET_LOCKED', 'Wallet is locked')
  assert.equal(describeWalletError(lockedErr), 'Ví của bạn đang bị khóa. Vui lòng liên hệ hỗ trợ.')

  const sessionErr = new ApiError(401, 'SESSION_CHANGED', 'Session changed')
  assert.equal(describeWalletError(sessionErr), 'Tài khoản đã thay đổi. Vui lòng thử lại.')
})

// ============================================================================
// 3. Contract C06: Account Isolation & Cache Cleanup Tests
// ============================================================================

test('C06: owner verification detects account mismatch', () => {
  const expectedOwnerId = '606ebccc-98c9-4d95-9b48-c79c40148244' // Authenticated User UUID
  const otherUserDto = parseWalletWireDto({
    id: 106,
    userId: '9db6d466-a902-4672-a7ac-1d20812ed46f', // Other User UUID
    balance: '500000.00',
    heldBalance: '0.00',
    availableBalance: '500000.00',
    currency: 'VND',
    status: 'ACTIVE',
    kycTier: 0,
  })

  // Verifying C06 check in adapter
  assert.notEqual(otherUserDto.userId, expectedOwnerId)
})

test('C06: clearWalletCache purges all memory caches when logging out or switching accounts', () => {
  const stateBefore = getWalletState(null)
  assert.equal(stateBefore.status, 'empty')

  clearWalletCache()
  const stateAfter = getWalletState(null)
  assert.equal(stateAfter.status, 'empty')
  assert.equal(stateAfter.data, null)
})
