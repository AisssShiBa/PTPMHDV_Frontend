import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { server } from '@/mocks/server'
import { useAuthStore } from '@/features/auth'
import { VoucherPickerModal, type UserVoucher } from '@/features/voucher'
import { topupIntent, billPayIntent } from '@/features/utilities/schemas'
import { resolveIdempotencyKey } from '@/features/utilities/idempotency'
import { UtilitiesWorkspace } from '@/features/utilities/components/UtilitiesWorkspace'
import { OrderStatusPanel } from '@/features/utilities/components/OrderStatusPanel'
import { TransferForm } from '@/features/payment'
import { WalletTransactions } from '@/features/wallet/components/WalletTransactions'

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  )
}

const USER_ID = '11111111-1111-4111-8111-111111111111'
const PAYMENT_UUID = '99999999-9999-4999-8999-999999999999'

const eligibleVoucher: UserVoucher = {
  id: 'uv-1',
  userId: USER_ID,
  voucherId: 'v-1',
  status: 'CLAIMED',
  paymentId: null,
  claimedAt: '2026-12-25T08:00:00.000Z',
  usedAt: null,
  eligible: true,
  originalAmount: '100000',
  discountAmount: '5000',
  finalAmount: '95000',
  voucher: {
    id: 'v-1',
    code: 'NAPTHE5K',
    title: 'Giảm 5.000đ nạp điện thoại',
    discountType: 'FIXED',
    discountValue: '5000',
    maxDiscountAmount: null,
    minOrderAmount: '50000',
    applicableTypes: ['PHONE_TOPUP'],
    totalQuota: 200,
    usedCount: 10,
    remainingQuota: 190,
    perUserLimit: 2,
    startAt: '2026-01-01T00:00:00.000Z',
    endAt: '2027-12-31T23:59:59.000Z',
    status: 'ACTIVE'
  }
}

const ineligibleVoucher: UserVoucher = {
  id: 'uv-2',
  userId: USER_ID,
  voucherId: 'v-2',
  status: 'CLAIMED',
  paymentId: null,
  claimedAt: '2026-12-25T08:00:00.000Z',
  usedAt: null,
  eligible: false,
  errorCode: 'VOUCHER_MIN_ORDER_NOT_MET',
  missingAmount: '50000',
  reason: 'Đơn hàng chưa đạt giá trị tối thiểu 150000đ.',
  originalAmount: '100000',
  discountAmount: '0',
  finalAmount: '100000',
  voucher: {
    id: 'v-2',
    code: 'GIAM20K',
    title: 'Giảm 20.000đ cho đơn từ 150K',
    discountType: 'FIXED',
    discountValue: '20000',
    maxDiscountAmount: null,
    minOrderAmount: '150000',
    applicableTypes: ['PHONE_TOPUP'],
    totalQuota: 100,
    usedCount: 5,
    remainingQuota: 95,
    perUserLimit: 1,
    startAt: '2026-01-01T00:00:00.000Z',
    endAt: '2027-12-31T23:59:59.000Z',
    status: 'ACTIVE'
  }
}

beforeEach(() => {
  useAuthStore.setState({
    accessToken: 'synthetic-token',
    user: {
      id: USER_ID,
      username: 'nguyen',
      email: 'nguyen@example.com',
      phone: '0912345678',
      role: 'USER',
      kycTier: 1
    } as never
  })
})

describe('VoucherPickerModal [FE-04]', () => {
  it('fetches /vouchers/me with paymentType & amount, groups eligible vs ineligible with missingAmount, and allows selecting/clearing', async () => {
    const user = userEvent.setup()
    const captured: { params?: URLSearchParams } = {}
    const onSelect = vi.fn()
    const onOpenChange = vi.fn()

    server.use(
      http.get('*/api/vouchers/me', ({ request }) => {
        captured.params = new URL(request.url).searchParams
        return HttpResponse.json({
          success: true,
          data: [eligibleVoucher, ineligibleVoucher]
        })
      })
    )

    renderWithClient(
      <VoucherPickerModal
        open
        onOpenChange={onOpenChange}
        paymentType="PHONE_TOPUP"
        amount="100000"
        selectedCode={null}
        onSelect={onSelect}
      />
    )

    await waitFor(() => {
      expect(screen.getByText('Đủ điều kiện (1)')).toBeInTheDocument()
      expect(screen.getByText('Chưa đủ điều kiện (1)')).toBeInTheDocument()
    })

    expect(captured.params?.get('status')).toBe('CLAIMED')
    expect(captured.params?.get('paymentType')).toBe('PHONE_TOPUP')
    expect(captured.params?.get('amount')).toBe('100000')
    expect(screen.getByText(/Mua thêm 50\.000\s*₫ để áp dụng/)).toBeInTheDocument()

    await user.click(screen.getByText('NAPTHE5K'))
    expect(onSelect).toHaveBeenCalledWith('NAPTHE5K')
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})

describe('Utilities Idempotency with voucherCode [FE-05]', () => {
  it('generates a new Idempotency-Key when voucherCode is added, changed, or cleared, and reuses when unchanged', () => {
    const intentNoVoucher = topupIntent({ phone: '0912345678', amount: '100000' })
    const intentVoucherA = topupIntent({ phone: '0912345678', amount: '100000', voucherCode: 'NAPTHE5K' })
    const intentVoucherB = topupIntent({ phone: '0912345678', amount: '100000', voucherCode: 'CHAOBAN' })

    expect(intentNoVoucher).toBe('TOPUP|0912345678|100000')
    expect(intentVoucherA).toBe('TOPUP|0912345678|100000|voucher:NAPTHE5K')

    const k1 = resolveIdempotencyKey(null, intentNoVoucher)
    const k1Same = resolveIdempotencyKey(k1, intentNoVoucher)
    expect(k1Same.key).toBe(k1.key)

    const k2 = resolveIdempotencyKey(k1, intentVoucherA)
    expect(k2.key).not.toBe(k1.key)

    const k3 = resolveIdempotencyKey(k2, intentVoucherB)
    expect(k3.key).not.toBe(k2.key)

    const k4 = resolveIdempotencyKey(k3, intentNoVoucher)
    expect(k4.key).not.toBe(k3.key)

    const billIntentA = billPayIntent({
      provider: 'EVN',
      customerCode: 'PE01001',
      amount: '200000',
      voucherCode: 'HOADON15K'
    })
    expect(billIntentA).toBe('BILL|EVN|PE01001|200000|voucher:HOADON15K')
  })
})

describe('UtilitiesWorkspace Voucher Integration [FE-05]', () => {
  it('previews selected voucher, sends voucherCode on checkout, and auto-clears voucher on backend VOUCHER_* error', async () => {
    const user = userEvent.setup()
    let sentCheckoutBody: Record<string, unknown> | null = null

    server.use(
      http.get('*/api/wallets/me', () =>
        HttpResponse.json({
          success: true,
          data: {
            id: 'wallet-1',
            userId: USER_ID,
            balance: '500000',
            availableBalance: '500000',
            heldBalance: '0',
            currency: 'VND',
            status: 'ACTIVE'
          }
        })
      ),
      http.get('*/api/vouchers/me', () =>
        HttpResponse.json({
          success: true,
          data: [eligibleVoucher]
        })
      ),
      http.post('*/api/vouchers/preview', () =>
        HttpResponse.json({
          success: true,
          data: {
            eligible: true,
            originalAmount: '100000',
            discountAmount: '5000',
            finalAmount: '95000'
          }
        })
      ),
      http.post('*/api/utilities/topup', async ({ request }) => {
        sentCheckoutBody = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(
          {
            success: false,
            error: { code: 'VOUCHER_EXPIRED', message: 'Voucher expired' }
          },
          { status: 400 }
        )
      })
    )

    renderWithClient(<UtilitiesWorkspace />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Chọn mã giảm giá/i })).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: /Chọn mã giảm giá/i }))
    await waitFor(() => {
      expect(screen.getByText('NAPTHE5K')).toBeInTheDocument()
    })
    await user.click(screen.getByText('NAPTHE5K'))

    await waitFor(() => {
      expect(screen.getByText(/-5\.000\s*₫/)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Thanh toán ngay 95\.000\s*₫/i })).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: /Thanh toán ngay 95\.000\s*₫/i }))

    await waitFor(() => {
      expect(sentCheckoutBody?.voucherCode).toBe('NAPTHE5K')
      expect(screen.getByRole('alert')).toHaveTextContent(/hết hạn/i)
      // Invalid voucher is automatically cleared back to "Chọn mã giảm giá"
      expect(screen.getByRole('button', { name: /Chọn mã giảm giá/i })).toBeInTheDocument()
    })
  })
})

describe('P2P TransferForm has no voucher UI [FE-05]', () => {
  it('does not render any voucher selection button on P2P TransferForm', () => {
    renderWithClient(
      <TransferForm
        recipient={{
          query: '',
          name: null,
          error: '',
          loading: false,
          cooldown: 0,
          onChange: vi.fn(),
          onLookup: vi.fn()
        }}
        transfer={{
          amount: '100000',
          message: '',
          availableBalance: '500000',
          limitError: null,
          onAmountChange: vi.fn(),
          onMessageChange: vi.fn()
        }}
        isQuoting={false}
        onSubmit={vi.fn()}
      />
    )
    expect(screen.queryByText(/Chọn mã giảm giá/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Voucher/i)).not.toBeInTheDocument()
  })
})

describe('Voucher Receipt & Transaction Detail Display [FE-06]', () => {
  it('displays voucher details on OrderStatusPanel', () => {
    renderWithClient(
      <OrderStatusPanel
        order={{
          orderId: 'order-1',
          type: 'TELCO_TOPUP',
          status: 'SUCCESS',
          amount: '100000',
          discountAmount: '5000',
          finalAmount: '95000',
          voucherCode: 'NAPTHE5K',
          target: '0912345678',
          providerCode: null,
          providerRef: 'TELCO-123',
          paymentId: PAYMENT_UUID,
          failureReason: null,
          createdAt: '2026-12-25T09:00:00.000Z',
          updatedAt: '2026-12-25T09:01:00.000Z'
        }}
        onReset={vi.fn()}
      />
    )

    expect(screen.getByText('NAPTHE5K')).toBeInTheDocument()
    expect(screen.getByText('Giá gốc')).toBeInTheDocument()
    expect(screen.getByText(/100\.000\s*₫/)).toBeInTheDocument()
    expect(screen.getByText(/-5\.000\s*₫/)).toBeInTheDocument()
    expect(screen.getAllByText(/95\.000\s*₫/).length).toBeGreaterThanOrEqual(1)
  })

  it('displays applied voucher block in WalletTransactions detail modal when payment has voucherCode', async () => {
    const user = userEvent.setup()

    server.use(
      http.get('*/api/wallets/me/ledger', () =>
        HttpResponse.json({
          success: true,
          data: {
            items: [
              {
                id: 'ledger-1',
                direction: 'DEBIT',
                transferType: 'PAYMENT',
                amount: '95000',
                balanceAfter: '405000',
                referenceId: PAYMENT_UUID,
                note: 'Nạp ĐT có voucher',
                createdAt: '2026-12-25T09:00:00.000Z'
              }
            ],
            nextCursor: null
          }
        })
      ),
      http.get(`*/api/payments/${PAYMENT_UUID}`, () =>
        HttpResponse.json({
          success: true,
          data: {
            id: PAYMENT_UUID,
            amount: '95000',
            originalAmount: '100000',
            discountAmount: '5000',
            voucherCode: 'NAPTHE5K',
            userVoucherId: 'uv-1',
            status: 'SUCCESS',
            createdAt: '2026-12-25T09:00:00.000Z'
          }
        })
      )
    )

    renderWithClient(<WalletTransactions />)

    await waitFor(() => {
      expect(screen.getByText('Nạp ĐT có voucher')).toBeInTheDocument()
    })

    await user.click(screen.getByText('Nạp ĐT có voucher'))

    await waitFor(() => {
      expect(screen.getByText('Ưu đãi Voucher đã áp dụng')).toBeInTheDocument()
      expect(screen.getByText('NAPTHE5K')).toBeInTheDocument()
      expect(screen.getByText(/100\.000\s*₫/)).toBeInTheDocument()
      expect(screen.getByText(/-5\.000\s*₫/)).toBeInTheDocument()
    })
  })
})
