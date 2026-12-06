import { afterEach, describe, expect, it, vi } from 'vitest'
import { createKycWalletRefresh } from './kycWalletRefresh'

describe('wallet refresh after KYC notifications', () => {
  afterEach(() => vi.useRealTimers())

  it('refreshes immediately and rechecks after Wallet has consumed the event', () => {
    vi.useFakeTimers()
    let storedTier = 0
    let displayedTier = 0
    const refresh = vi.fn(() => { displayedTier = storedTier })
    const kyc = createKycWalletRefresh('owner', () => true, refresh)

    kyc.onNotification({ userId: 'owner', type: 'KYC_APPROVED' })
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(displayedTier).toBe(0)

    vi.advanceTimersByTime(3000)
    kyc.onNotification({ userId: 'owner', type: 'KYC_TIER_CHANGED' })
    vi.advanceTimersByTime(1000)
    expect(refresh).toHaveBeenCalledTimes(1)

    storedTier = 1
    vi.runAllTimers()
    expect(refresh).toHaveBeenCalledTimes(2)
    expect(displayedTier).toBe(1)
  })

  it('ignores other owners and cancels the delayed reload when the session ends', () => {
    vi.useFakeTimers()
    let active = true
    const refresh = vi.fn()
    const kyc = createKycWalletRefresh('owner', () => active, refresh)

    kyc.onNotification({ userId: 'other', type: 'KYC_APPROVED' })
    kyc.onNotification({ userId: 'owner', type: 'PAYMENT_SUCCESS' })
    expect(refresh).not.toHaveBeenCalled()

    kyc.onNotification({ userId: 'owner', type: 'KYC_REJECTED' })
    expect(refresh).toHaveBeenCalledTimes(1)
    active = false
    kyc.dispose()
    kyc.onNotification({ userId: 'owner', type: 'KYC_TIER_CHANGED' })
    vi.runAllTimers()
    expect(refresh).toHaveBeenCalledTimes(1)
  })
})
