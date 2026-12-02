import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@finvault/api-client'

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

    const outcome = await confirmUtilityPayment(
      { orderId: 'order-from-server', paymentId: 'payment-from-server', pin: '123456', amount: '97000' },
      { verifyPin, confirmPayment },
    )

    expect(outcome).toEqual({ status: 'resolved' })
    expect(verifyPin).toHaveBeenCalledWith({
      pin: '123456',
      paymentId: 'payment-from-server',
      amount: '97000',
    })
    expect(confirmPayment).toHaveBeenCalledWith('payment-from-server', 'one-time-token')
    expect(confirmPayment).toHaveBeenCalledTimes(1)
  })

  it('reconciles an indeterminate confirm through Payment and order reads instead of failing early', async () => {
    const verifyPin = vi.fn(async () => ({ transactionToken: 'one-time-token', expiresIn: 60 }))
    const confirmPayment = vi.fn(async () => {
      throw new ApiError(0, 'TIMEOUT', 'timeout', undefined, undefined, true)
    })
    const getPayment = vi.fn(async () => ({ status: 'PROCESSING' as const }))
    const getOrder = vi.fn(async () => ({
      orderId: 'order-from-server',
      type: 'TELCO_TOPUP' as const,
      status: 'PAID',
      amount: '100000',
      discountAmount: '3000',
      target: '0912345678',
      paymentId: 'payment-from-server',
      createdAt: '2026-12-02T12:00:00Z',
      updatedAt: '2026-12-02T12:00:00Z',
    }))

    const outcome = await confirmUtilityPayment(
      { orderId: 'order-from-server', paymentId: 'payment-from-server', pin: '123456', amount: '97000' },
      { verifyPin, confirmPayment, getPayment, getOrder },
    )

    expect(outcome).toEqual({ status: 'processing' })
    expect(getPayment).toHaveBeenCalledWith('payment-from-server')
    expect(getOrder).toHaveBeenCalledWith('order-from-server')
    expect(confirmPayment).toHaveBeenCalledTimes(1)
  })

  it('recognizes successful Payment even when the order read temporarily fails', async () => {
    const confirmPayment = vi.fn(async () => {
      throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'service unavailable')
    })
    const getPayment = vi.fn(async () => ({ status: 'SUCCESS' as const }))
    const getOrder = vi.fn(async () => { throw new Error('order read unavailable') })

    const outcome = await confirmUtilityPayment(
      { orderId: 'order-from-server', paymentId: 'payment-from-server', pin: '123456', amount: '97000' },
      {
        verifyPin: vi.fn(async () => ({ transactionToken: 'one-time-token', expiresIn: 60 })),
        confirmPayment,
        getPayment,
        getOrder,
      },
    )

    expect(outcome).toEqual({ status: 'resolved' })
    expect(getOrder).toHaveBeenCalledWith('order-from-server')
    expect(confirmPayment).toHaveBeenCalledTimes(1)
  })

  it('does not read Payment or the order for a definitive PIN or token error', async () => {
    const getPayment = vi.fn()
    const getOrder = vi.fn()
    const input = { orderId: 'order-from-server', paymentId: 'payment-from-server', pin: '123456', amount: '97000' }

    await expect(confirmUtilityPayment(input, {
      verifyPin: vi.fn(async () => {
        throw new ApiError(401, 'PIN_INVALID', 'invalid pin')
      }),
      confirmPayment: vi.fn(),
      getPayment,
      getOrder,
    })).rejects.toMatchObject({ code: 'PIN_INVALID' })

    await expect(confirmUtilityPayment(input, {
      verifyPin: vi.fn(async () => ({ transactionToken: 'expired-token', expiresIn: 60 })),
      confirmPayment: vi.fn(async () => {
        throw new ApiError(401, 'TXN_TOKEN_EXPIRED', 'expired token')
      }),
      getPayment,
      getOrder,
    })).rejects.toMatchObject({ code: 'TXN_TOKEN_EXPIRED' })

    expect(getPayment).not.toHaveBeenCalled()
    expect(getOrder).not.toHaveBeenCalled()
  })

  it('does not call Payment when the PIN is malformed', async () => {
    const verifyPin = vi.fn(async () => ({ transactionToken: 'one-time-token', expiresIn: 60 }))
    const confirmPayment = vi.fn(async () => ({ status: 'SUCCESS' }))

    await expect(confirmUtilityPayment(
      { orderId: 'order-from-server', paymentId: 'payment-from-server', pin: '123', amount: '97000' },
      { verifyPin, confirmPayment },
    )).rejects.toThrow('INVALID_PIN_FORMAT')
    expect(verifyPin).not.toHaveBeenCalled()
    expect(confirmPayment).not.toHaveBeenCalled()
  })
})
