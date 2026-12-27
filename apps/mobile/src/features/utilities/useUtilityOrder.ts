import { useCallback, useEffect, useMemo, useState } from 'react'
import type { PinVerifyResponse } from '@finvault/api-client'
import { api } from '../../lib/api'
import { tryCreateSecureUuid } from '../../lib/secureUuid'
import { syncWalletAfterOrder } from '../wallet/wallet.sync'
import { createPhoneTopup, getUtilityOrder, payBill } from './utilities.adapter'
import type { UtilityOrderDto } from './utility.schema'

export type UtilityCreatePayload =
  | {
    intentId: string
    formAmount: string
    kind: 'topup'
    payload: { phone: string; amount: string; voucherCode?: string }
  }
  | {
    intentId: string
    formAmount: string
    kind: 'bill'
    payload: { provider: string; customerCode: string; amount: string; voucherCode?: string }
  }

export interface UtilityOrderDeps {
  createTopup?: (payload: { phone: string; amount: string; voucherCode?: string }, idempotencyKey: string) => Promise<UtilityOrderDto>
  createBill?: (payload: { provider: string; customerCode: string; amount: string; voucherCode?: string }, idempotencyKey: string) => Promise<UtilityOrderDto>
  getOrder?: (orderId: string) => Promise<UtilityOrderDto>
  getPayment?: (paymentId: string) => Promise<{ amount: string }>
  verifyPin?: (payload: { pin: string; paymentId: string; amount: string }) => Promise<PinVerifyResponse>
  refreshWallet?: (ownerId: string) => Promise<unknown>
  generateKey?: () => string
  now?: () => number
}

export function normalizeVndAmount(amount: string): string {
  const normalized = amount.replace(/\.00$/, '').replace(/^\./, '')
  return /^\d+$/.test(normalized) ? normalized : ''
}

export class UtilityOrderController {
  private readonly keys = new Map<string, string>()
  private readonly timers = new Set<ReturnType<typeof setTimeout>>()
  private readonly paymentSyncedOrders = new Set<string>()
  private readonly refundSyncedOrders = new Set<string>()
  private resumedOrder: UtilityOrderDto | null = null
  private stopped = false

  constructor(private readonly ownerId: string, private readonly deps: UtilityOrderDeps = {}) {}

  createKey(intentId: string): string {
    const current = this.keys.get(intentId)
    if (current) return current
    const key = this.deps.generateKey?.() ?? tryCreateSecureUuid()
    if (!key) throw new Error('MISSING_CSPRNG_UUID')
    this.keys.set(intentId, key)
    return key
  }

  async createOrder(input: UtilityCreatePayload): Promise<UtilityOrderDto> {
    const key = this.createKey(input.intentId)
    let order: UtilityOrderDto
    if (input.kind === 'topup') {
      order = await (this.deps.createTopup ?? createPhoneTopup)(input.payload, key)
    } else {
      order = await (this.deps.createBill ?? payBill)(input.payload, key)
    }
    this.resumedOrder = order
    return order
  }

  async getPaymentAmount(order: UtilityOrderDto, expectedFormAmount = order.amount): Promise<{ amount: string; mismatched: boolean }> {
    if (!order.paymentId) return { amount: '', mismatched: false }
    const payment = await (this.deps.getPayment ?? ((paymentId: string) =>
      api.payments.getById(paymentId)
    ))(order.paymentId)
    const formAmount = normalizeVndAmount(expectedFormAmount)
    const paymentAmount = normalizeVndAmount(payment.amount)
    return { amount: paymentAmount, mismatched: Boolean(formAmount) && formAmount !== paymentAmount }
  }

  async refreshOrder(orderId: string): Promise<UtilityOrderDto> {
    const updated = await (this.deps.getOrder ?? getUtilityOrder)(orderId)
    this.resumedOrder = updated
    return updated
  }

  async verifyPin(pin: string, order: UtilityOrderDto, amount: string): Promise<PinVerifyResponse> {
    if (!order.paymentId) throw new Error('PAYMENT_ID_REQUIRED')
    const verify = this.deps.verifyPin ?? ((payload: { pin: string; paymentId: string; amount: string }) => api.pin.verify(payload))
    return verify({ pin, paymentId: order.paymentId, amount })
  }

  async refreshRefund(ownerId: string): Promise<unknown> {
    if (this.deps.refreshWallet) return this.deps.refreshWallet(ownerId)
    return syncWalletAfterOrder(ownerId, { reason: 'refund', scope: 'wallet-and-ledger' })
  }

  async refreshUtility(ownerId: string): Promise<unknown> {
    if (this.deps.refreshWallet) return this.deps.refreshWallet(ownerId)
    return syncWalletAfterOrder(ownerId, { reason: 'utility', scope: 'wallet-and-ledger' })
  }

  poll(orderId: string, onUpdate: (order: UtilityOrderDto) => void, onError?: (error: unknown) => void): () => void {
    let delay = 1000
    const getOrder = this.deps.getOrder ?? getUtilityOrder
    let cancelled = false

    const schedule = (delayMs: number) => {
      const timer = setTimeout(() => {
        this.timers.delete(timer)
        void tick()
      }, delayMs)
      this.timers.add(timer)
    }

    const tick = async () => {
      if (cancelled || this.stopped) return
      try {
        const order = await getOrder(orderId)
        if (cancelled || this.stopped) return
        onUpdate(order)
        if (order.status === 'PAID' || order.status === 'SUCCESS') {
          if (!this.paymentSyncedOrders.has(orderId)) {
            this.paymentSyncedOrders.add(orderId)
            try {
              await this.refreshUtility(this.ownerId)
            } catch (error) {
              onError?.(error)
            }
          }
        }
        if (order.status === 'REFUNDED' && !this.refundSyncedOrders.has(orderId)) {
          this.refundSyncedOrders.add(orderId)
          try {
            await this.refreshRefund(this.ownerId)
          } catch (error) {
            onError?.(error)
          }
        }
        if (['SUCCESS', 'FAILED', 'REFUNDED', 'REFUND_FAILED'].includes(order.status)) {
          return
        }
        delay = delay >= 5000 ? 10000 : Math.min(delay * 2, 5000)
        schedule(delay)
      } catch (error) {
        if (!cancelled && !this.stopped) {
          onError?.(error)
          delay = delay >= 5000 ? 10000 : Math.min(delay * 2, 5000)
          schedule(delay)
        }
      }
    }

    void tick()
    return () => {
      cancelled = true
      for (const timer of this.timers) clearTimeout(timer)
      this.timers.clear()
    }
  }

  resume(): UtilityOrderDto | null {
    return this.resumedOrder
  }

  destroy(): void {
    this.stopped = true
    for (const timer of this.timers) clearTimeout(timer)
    this.timers.clear()
  }
}

export function useUtilityOrder(ownerId: string) {
  const [order, setOrder] = useState<UtilityOrderDto | null>(null)
  const controller = useMemo(() => new UtilityOrderController(ownerId), [ownerId])

  useEffect(() => () => controller.destroy(), [controller])

  const createOrder = useCallback(async (input: UtilityCreatePayload) => {
    const created = await controller.createOrder(input)
    setOrder(created)
    return created
  }, [controller])

  const poll = useCallback(
    (orderId: string, onError?: (error: unknown) => void) => controller.poll(orderId, setOrder, onError),
    [controller],
  )

  const refreshOrder = useCallback(async (orderId: string) => {
    const updated = await controller.refreshOrder(orderId)
    setOrder(updated)
    return updated
  }, [controller])

  const getPaymentAmount = useCallback(
    (current: UtilityOrderDto, expectedFormAmount?: string) => controller.getPaymentAmount(current, expectedFormAmount),
    [controller],
  )

  const verifyPin = useCallback(
    (pin: string, current: UtilityOrderDto, amount: string) => controller.verifyPin(pin, current, amount),
    [controller],
  )

  return {
    order,
    createOrder,
    poll,
    refreshOrder,
    resume: useCallback(() => controller.resume(), [controller]),
    getPaymentAmount,
    verifyPin,
  }
}
