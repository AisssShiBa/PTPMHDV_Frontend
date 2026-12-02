import { describe, expect, it, vi } from 'vitest'

vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
  deleteItemAsync: vi.fn(async () => undefined),
}))

import { confirmUtilityPayment } from './utilities.adapter'

describe('utility payment bridge', () => {
  it('sends Payment’s amount and ID to the shared PIN verifier, then confirms with its one-time token', async () => {
    const verifyPin = vi.fn(async () => ({ transactionToken: 'one-time-token', expiresIn: 60 }))
    const confirmPayment = vi.fn(async () => ({ status: 'SUCCESS' }))

    await confirmUtilityPayment(
      { paymentId: 'payment-from-server', pin: '123456', amount: '97000' },
      { verifyPin, confirmPayment },
    )

    expect(verifyPin).toHaveBeenCalledWith({
      pin: '123456',
      paymentId: 'payment-from-server',
      amount: '97000',
    })
    expect(confirmPayment).toHaveBeenCalledWith('payment-from-server', 'one-time-token')
  })

  it('does not call Payment when the PIN is malformed', async () => {
    const verifyPin = vi.fn(async () => ({ transactionToken: 'one-time-token', expiresIn: 60 }))
    const confirmPayment = vi.fn(async () => ({ status: 'SUCCESS' }))

    await expect(confirmUtilityPayment(
      { paymentId: 'payment-from-server', pin: '123', amount: '97000' },
      { verifyPin, confirmPayment },
    )).rejects.toThrow('INVALID_PIN_FORMAT')
    expect(verifyPin).not.toHaveBeenCalled()
    expect(confirmPayment).not.toHaveBeenCalled()
  })
})
