import { describe, expect, it, vi } from 'vitest'

vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
}))
vi.mock('react-native', () => ({
  useEffect: vi.fn(),
  useRef: vi.fn(),
  useState: vi.fn(),
}))
import { UtilityOrderController } from './useUtilityOrder'
import type { UtilityOrderDto } from './utility.schema'

const order = (status: UtilityOrderDto['status'], paymentId: string | null = '00000000-0000-4000-8000-000000000010'): UtilityOrderDto => ({
  orderId: '00000000-0000-4000-8000-000000000001',
  type: 'TELCO_TOPUP',
  status,
  amount: '50000',
  discountAmount: '1500',
  target: '0912345678',
  paymentId,
  createdAt: '2026-12-02T12:00:00Z',
  updatedAt: '2026-12-02T12:00:00Z',
})

describe('utility order controller', () => {
  it('uses one key for repeated and retry calls', async () => {
    const createTopup = vi.fn(async () => order('PENDING_PAYMENT'))
    const controller = new UtilityOrderController('u1', {
      createTopup,
      generateKey: () => '11111111-1111-4111-8111-111111111111',
    })
    const input = { intentId: 'intent-a', kind: 'topup' as const, formAmount: '50000', payload: { phone: '0912345678', amount: '50000' } }
    await controller.createOrder(input)
    await controller.createOrder(input)
    expect(createTopup).toHaveBeenCalledTimes(2)
    expect(createTopup).toHaveBeenNthCalledWith(1, { phone: '0912345678', amount: '50000' }, '11111111-1111-4111-8111-111111111111')
    expect(createTopup).toHaveBeenNthCalledWith(2, { phone: '0912345678', amount: '50000' }, '11111111-1111-4111-8111-111111111111')
  })

  it('detects mismatched payment amount', async () => {
    const controller = new UtilityOrderController('u1', {
      getPayment: vi.fn(async () => ({ amount: '60000.00' })),
    })
    const result = await controller.getPaymentAmount(order('PENDING_PAYMENT'))
    expect(result.amount).toBe('60000')
    expect(result.mismatched).toBe(true)
  })

  it('compares the Payment amount to the submitted form amount, not a client-calculated amount', async () => {
    const controller = new UtilityOrderController('u1', {
      getPayment: vi.fn(async () => ({ amount: '97000.00' })),
    })
    const result = await controller.getPaymentAmount(order('PENDING_PAYMENT'), '100000')

    expect(result).toEqual({ amount: '97000', mismatched: true })
  })

  it('does not refresh the wallet when polling confirms a successful purchase', async () => {
    const refreshWallet = vi.fn(async () => undefined)
    const getOrder = vi.fn(async () => order('SUCCESS'))
    const controller = new UtilityOrderController('u1', { getOrder, refreshWallet })
    const updates: string[] = []
    controller.poll(order('PENDING_PAYMENT').orderId, (value) => updates.push(value.status))
    await Promise.resolve()
    await Promise.resolve()
    expect(updates).toContain('SUCCESS')
    expect(refreshWallet).not.toHaveBeenCalled()
  })

  it('refreshes wallet only for REFUNDED', async () => {
    vi.useFakeTimers()
    const refreshWallet = vi.fn(async () => undefined)
    const getOrder = vi.fn()
      .mockResolvedValueOnce(order('REFUND_REQUESTED'))
      .mockResolvedValueOnce(order('REFUNDED'))
    const controller = new UtilityOrderController('u1', { getOrder, refreshWallet })
    const updates: string[] = []
    controller.poll(order('PENDING_PAYMENT').orderId, (value) => updates.push(value.status))
    await vi.runAllTimersAsync()
    await vi.runAllTimersAsync()
    expect(updates).toContain('REFUND_REQUESTED')
    expect(updates).toContain('REFUNDED')
    expect(refreshWallet).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('stops at REFUND_FAILED without refreshing wallet data', async () => {
    const refreshWallet = vi.fn(async () => undefined)
    const getOrder = vi.fn(async () => order('REFUND_FAILED'))
    const controller = new UtilityOrderController('u1', { getOrder, refreshWallet })
    const updates: string[] = []

    controller.poll(order('PENDING_PAYMENT').orderId, (value) => updates.push(value.status))
    await Promise.resolve()
    await Promise.resolve()

    expect(updates).toContain('REFUND_FAILED')
    expect(refreshWallet).not.toHaveBeenCalled()
    controller.destroy()
  })

  it('destroy cancels polling timers', () => {
    vi.useFakeTimers()
    const getOrder = vi.fn(async () => order('PROVIDER_PENDING'))
    const controller = new UtilityOrderController('u1', { getOrder })
    controller.poll(order('PENDING_PAYMENT').orderId, vi.fn())
    controller.destroy()
    expect(vi.getTimerCount()).toBe(0)
    vi.useRealTimers()
  })
})
