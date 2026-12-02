import { describe, expect, it } from 'vitest'
import {
  formatUtilityTimestamp,
  getUtilityResultPresentation,
  normalizeVietnamesePhone,
  TOPUP_DENOMINATIONS,
  utilityErrorMessage,
} from './utilities.presentation'
import { parseUtilityOrder } from './utility.schema'

const createOrder = (status: string, overrides: Record<string, unknown> = {}) => parseUtilityOrder({
  orderId: '00000000-0000-4000-8000-000000000001',
  type: 'BILL_PAY',
  status,
  amount: '100000',
  discountAmount: '3000',
  target: 'EVN00100',
  paymentId: '00000000-0000-4000-8000-000000000002',
  createdAt: '2026-12-02T12:00:00Z',
  updatedAt: '2026-12-02T12:00:00Z',
  ...overrides,
})

describe('utility presentation', () => {
  it('normalizes +84 phones exactly like the backend and rejects unsupported formats', () => {
    expect(normalizeVietnamesePhone('+84912345678')).toBe('0912345678')
    expect(normalizeVietnamesePhone('0912345678')).toBe('0912345678')
    expect(normalizeVietnamesePhone('0123456789')).toBe('')
    expect(normalizeVietnamesePhone('0912 345 678')).toBe('')
  })

  it('maps utility error codes to Vietnamese messages without exposing raw server text', () => {
    expect(utilityErrorMessage({ code: 'INVALID_PHONE' })).toContain('Số điện thoại')
    expect(utilityErrorMessage({ code: 'INVALID_AMOUNT' })).toContain('Mệnh giá')
    expect(utilityErrorMessage({ code: 'IDEMPOTENCY_KEY_REUSED' })).toContain('kiểm tra trạng thái')
    expect(utilityErrorMessage({ code: 'BILL_AMOUNT_MISMATCH' })).toContain('tra cứu lại')
    expect(utilityErrorMessage({ code: 'BILL_NOT_FOUND' })).toContain('Không tìm thấy')
    expect(utilityErrorMessage({ code: 'PROVIDER_TIMEOUT' })).toContain('thử lại sau')
    expect(utilityErrorMessage({ code: 'INVALID_CUSTOMER_CODE' })).toContain('Mã khách hàng')
    expect(utilityErrorMessage({ code: 'INVALID_CUSTOMER_CODE' }))
      .not.toBe(utilityErrorMessage({ code: 'BILL_NOT_FOUND' }))
    expect(utilityErrorMessage({ code: 'INSUFFICIENT_FUNDS' })).toContain('Số dư ví không đủ')
    expect(utilityErrorMessage({ code: 'LIMIT_EXCEEDED' })).toContain('hạn mức')
  })

  it('uses the server discount value and never calculates a client payable amount', () => {
    const first = createOrder('PENDING_PAYMENT', { discountAmount: '3000' })
    const second = createOrder('PENDING_PAYMENT', { discountAmount: '7000' })

    expect(first.discountAmount).toBe('3000')
    expect(second.discountAmount).toBe('7000')
    expect(TOPUP_DENOMINATIONS).toEqual(['10000', '20000', '50000', '100000', '200000', '500000'])
  })

  it('presents all order statuses safely, including refund processing and unknown states', () => {
    expect(getUtilityResultPresentation(createOrder('PENDING_PAYMENT')).title).toBe('Đang xử lý')
    expect(getUtilityResultPresentation(createOrder('PAID')).action).toBe('wait')
    expect(getUtilityResultPresentation(createOrder('PROVIDER_PENDING')).title).toBe('Đang xử lý nhà cung cấp')
    expect(getUtilityResultPresentation(createOrder('SUCCESS')).action).toBe('home')
    expect(getUtilityResultPresentation(createOrder('FAILED', { failureReason: 'PROVIDER_REJECTED' })).title).toBe('Thất bại')
    expect(getUtilityResultPresentation(createOrder('REFUND_REQUESTED')).title).toBe('Đang xử lý hoàn tiền')
    expect(getUtilityResultPresentation(createOrder('REFUND_FAILED')).title).toBe('Hoàn tiền thất bại')
    expect(getUtilityResultPresentation(createOrder('REFUNDED')).title).toBe('Đã hoàn tiền vào ví')
    expect(getUtilityResultPresentation(createOrder('FUTURE_STATUS')).title).toBe('Đang cập nhật')
    expect(parseUtilityOrder({ ...createOrder('FUTURE_STATUS'), status: 'FUTURE_STATUS' }).status).toBe('FUTURE_STATUS')
    expect(formatUtilityTimestamp('2026-12-02T12:00:00Z')).toContain('02/12/2026')
  })
})
