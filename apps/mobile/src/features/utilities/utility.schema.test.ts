import { describe, expect, it } from 'vitest'
import { parseBillLookup, parseUtilityOrder } from './utility.schema'

describe('utility contract', () => {
  it('parses decimal and server statuses without Number conversion', () => {
    const order = parseUtilityOrder({
      orderId: '00000000-0000-4000-8000-000000000001',
      type: 'TELCO_TOPUP',
      status: 'REFUND_REQUESTED',
      amount: '50000.00',
      discountAmount: '1500.00',
      target: '0912345678',
      createdAt: '2026-12-02T12:00:00Z',
      updatedAt: '2026-12-02T12:00:00Z',
    })
    expect(order.amount).toBe('50000.00')
  })

  it('uses server bill amount and discount fields', () => {
    const bill = parseBillLookup({
      provider: 'EVN',
      customerCode: 'EVN123',
      customerName: 'Nguyen',
      amount: '35000',
      period: '2026-10',
      amountFormatted: '35.000đ',
    })
    expect(bill.amount).toBe('35000')
  })
})
