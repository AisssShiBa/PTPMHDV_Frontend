import { describe, expect, it } from 'vitest'
import { getUtilityStatusView, isTerminalUtilityStatus } from './status'

describe('utility status presentation', () => {
  it('does not present accepted or provider-pending states as completed', () => {
    for (const status of ['PENDING_PAYMENT', 'PAID', 'PROVIDER_PENDING', 'REFUND_REQUESTED']) {
      expect(getUtilityStatusView(status).tone).toBe('warning')
      expect(isTerminalUtilityStatus(status)).toBe(false)
    }
  })

  it('treats only known final payment outcomes as terminal', () => {
    for (const status of ['SUCCESS', 'FAILED', 'REFUNDED', 'REFUND_FAILED']) {
      expect(isTerminalUtilityStatus(status)).toBe(true)
    }
    expect(getUtilityStatusView('FUTURE_STATUS')).toEqual({ label: 'Đang cập nhật', tone: 'neutral' })
    expect(isTerminalUtilityStatus('FUTURE_STATUS')).toBe(false)
  })
})
