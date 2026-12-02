import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { syncWalletAfterOrder } from '../wallet/wallet.sync'
import { createPhoneTopup, getUtilityOrder, payBill } from './utilities.adapter'
import type { UtilityOrderDto } from './utility.schema'

export interface UtilityCreatePayload {
  intentId: string
  formAmount: string
  payload: { phone: string; amount: string } | { provider: string; customerCode: string; amount: string }
  kind: 'topup' | 'bill'
}

export interface UtilityOrderDeps {
  createTopup?: (payload: { phone: string; amount: string }, idempotencyKey: string) => Promise<UtilityOrderDto>
  createBill?: (payload: { provider: string; customerCode: string; amount: string }, idempotencyKey: string) => Promise<UtilityOrderDto>
  getOrder?: (orderId: string) => Promise<UtilityOrderDto>
  getPayment?: (paymentId: string) => Promise<{ amount: string }>
  verifyPin?: (payload: { pin: string; paymentId: string; amount: string }) => Promise<unknown>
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
  private resumedOrder: UtilityOrderDto | null = null
  private stopped = false

  constructor(private readonly ownerId: string, private readonly deps: UtilityOrderDeps = {}) {}

  createKey(intentId: string): string {
    const current = this.keys.get(intentId)
    if (current) return current
    const key = this.deps.generateKey?.() ?? globalThis.crypto.randomUUID()
    this.keys.set(intentId, key)
    return key
  }

  async createOrder(input: UtilityCreatePayload): Promise<UtilityOrderDto> {
    const key = this.createKey(input.intentId)
    let order: UtilityOrderDto
    if (input.kind === 'topup') {
      order = await (this.deps.createTopup ?? createPhoneTopup)(input.payload as { phone: string; amount: string }, key)
    } else {
      order = await (this.deps.createBill ?? payBill)(input.payload as { provider: string; customerCode: string; amount: string }, key)
    }
    this.resumedOrder = order
    return order
  }

  async getPaymentAmount(order: UtilityOrderDto): Promise<{ amount: string; mismatched: boolean }> {
    if (!order.paymentId) return { amount: '', mismatched: false }
    const payment = await (this.deps.getPayment ?? ((paymentId: string) =>
      api.payments.getById(paymentId)
    ))(order.paymentId)
    const formAmount = normalizeVndAmount(order.amount)
    const paymentAmount = normalizeVndAmount(payment.amount)
    return { amount: paymentAmount, mismatched: Boolean(formAmount) && formAmount !== paymentAmount }
  }

  async verifyPin(pin: string, order: UtilityOrderDto, amount: string): Promise<unknown> {
    if (!order.paymentId) throw new Error('PAYMENT_ID_REQUIRED')
    const verify = this.deps.verifyPin ?? ((payload: { pin: string; paymentId: string; amount: string }) => api.pin.verify(payload))
    return verify({ pin, paymentId: order.paymentId, amount })
  }

  async refreshRefund(ownerId: string): Promise<unknown> {
    if (this.deps.refreshWallet) return this.deps.refreshWallet(ownerId)
    return syncWalletAfterOrder(ownerId, { reason: 'refund', scope: 'wallet-and-ledger' })
  }

  poll(orderId: string, onUpdate: (order: UtilityOrderDto) => void): () => void {
    let delay = 1000
    const getOrder = this.deps.getOrder ?? getUtilityOrder
    let cancelled = false

    const tick = async () => {
      if (cancelled || this.stopped) return
      try {
        const order = await getOrder(orderId)
        onUpdate(order)
        if (['SUCCESS', 'FAILED', 'REFUNDED', 'REFUND_FAILED'].includes(order.status)) {
          if (order.status === 'REFUNDED') void this.refreshRefund(this.ownerId)
          return
        }
        delay = delay >= 5000 ? 10000 : Math.min(delay * 2, 5000)
        const timer = setTimeout(tick, delay)
        this.timers.add(timer)
      } catch {
        const timer = setTimeout(tick, delay)
        this.timers.add(timer)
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
  const [controller] = useState(() => new UtilityOrderController(ownerId))

  useEffect(() => () => controller.destroy(), [controller])

  return {
    order,
    createOrder: async (input: UtilityCreatePayload) => {
      const created = await controller.createOrder(input)
      setOrder(created)
      return created
    },
    poll: (orderId: string) => controller.poll(orderId, setOrder),
    resume: () => controller.resume(),
    getPaymentAmount: (current: UtilityOrderDto) => controller.getPaymentAmount(current),
    verifyPin: (pin: string, current: UtilityOrderDto, amount: string) => controller.verifyPin(pin, current, amount),
  }
}
