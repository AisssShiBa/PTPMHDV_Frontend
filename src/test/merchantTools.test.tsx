import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { server } from '@/mocks/server'
import { MerchantOverview } from '@/features/merchant'
import { useAuthStore } from '@/features/auth/stores/useAuthStore'
import { MOCK_AUTH_USER as MOCK_USER } from '@/features/auth/fixtures/auth.fixtures'

const owner = '10000000-0000-4000-8000-000000000001'
const mid = '20000000-0000-4000-8000-000000000001'
const oid = '30000000-0000-4000-8000-000000000001'

const merchant = {
  id: mid,
  ownerId: owner,
  businessName: 'Cửa hàng tổng hợp',
  taxId: null,
  bankAccount: '97042212345678',
  status: 'APPROVED',
  createdAt: '2026-11-13T00:00:00Z',
  updatedAt: '2026-11-13T00:00:00Z',
}

const outlet = {
  id: oid,
  merchantId: mid,
  code: 'SYNTHETIC-01',
  name: 'Quầy tổng hợp',
  createdAt: merchant.createdAt,
  updatedAt: merchant.updatedAt,
}

let client: QueryClient

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  useAuthStore.setState({
    user: { ...MOCK_USER, id: owner },
    accessToken: 'synthetic',
    initialized: true,
  })
  server.use(
    http.get('*/merchants/me', () =>
      HttpResponse.json({ success: true, data: merchant }),
    ),
    http.get('*/merchants/:id/wallet', () =>
      HttpResponse.json({
        success: true,
        data: {
          merchantId: mid,
          provisioned: true,
          balance: '500000.00',
          heldBalance: '0.00',
          availableBalance: '500000.00',
          currency: 'VND',
          status: 'ACTIVE',
        },
      }),
    ),
    http.get('*/merchants/:id/settlements', () =>
      HttpResponse.json({
        success: true,
        data: {
          merchantId: mid,
          autoSettleEnabled: false,
          autoSettleHour: 23,
          mdrRateBps: 0,
          bankAccount: '97042212345678',
          history: [],
        },
      }),
    ),
    http.get('*/merchants/:id/outlets', () =>
      HttpResponse.json({
        success: true,
        data: {
          content: [outlet],
          page: 1,
          limit: 10,
          totalElements: 1,
          totalPages: 1,
        },
      }),
    ),
    http.get('*/merchants/:id/outlets/:outlet/qr', () =>
      HttpResponse.json({
        success: true,
        data: {
          version: 1,
          merchantId: mid,
          outletId: oid,
          outletCode: outlet.code,
          issuedAt: 1,
          token: 'synthetic.signed',
          signature: 'signed',
          algorithm: 'HMAC-SHA256',
        },
      }),
    ),
  )
})

afterEach(() => {
  cleanup()
  client.clear()
  vi.restoreAllMocks()
  useAuthStore.getState().clearState()
})

function renderOverview() {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <MerchantOverview />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Merchant portal tools & 2-step PIN withdrawal', () => {
  it('hides outlet form by default and opens it only when clicking Thêm điểm bán', async () => {
    renderOverview()
    expect(await screen.findByText('Quầy tổng hợp')).toBeInTheDocument()
    expect(screen.queryByLabelText('Tên điểm bán')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Thêm điểm bán' }))
    expect(await screen.findByLabelText('Tên điểm bán')).toBeInTheDocument()
  })

  it('validates outlet code before HTTP and creates a new outlet', async () => {
    let createdPayload: Record<string, unknown> | undefined
    server.use(
      http.post('*/merchants/:id/outlets', async ({ request }) => {
        createdPayload = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(
          {
            success: true,
            data: {
              id: '30000000-0000-4000-8000-000000000002',
              merchantId: mid,
              code: 'QUAY-02',
              name: 'Quầy 2',
              createdAt: merchant.createdAt,
              updatedAt: merchant.updatedAt,
            },
          },
          { status: 201 },
        )
      }),
    )

    renderOverview()
    fireEvent.click(await screen.findByRole('button', { name: 'Thêm điểm bán' }))

    fireEvent.change(screen.getByLabelText('Tên điểm bán'), { target: { value: 'Quầy 2' } })
    fireEvent.change(screen.getByLabelText('Mã điểm bán'), { target: { value: 'BAD|CODE' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tạo điểm bán' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(createdPayload).toBeUndefined()

    fireEvent.change(screen.getByLabelText('Mã điểm bán'), { target: { value: 'QUAY-02' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tạo điểm bán' }))
    await waitFor(() =>
      expect(createdPayload).toEqual({ name: 'Quầy 2', code: 'QUAY-02' }),
    )
  })

  it('renders server QR in modal, supports print, and rejects mismatched merchant QR', async () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {})
    renderOverview()

    fireEvent.click(await screen.findByRole('button', { name: 'Xem QR' }))
    expect(await screen.findByTitle('QR điểm bán do máy chủ cấp')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'In QR điểm bán' }))
    expect(printSpy).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }))
    await waitFor(() =>
      expect(screen.queryByTitle('QR điểm bán do máy chủ cấp')).not.toBeInTheDocument(),
    )

    server.use(
      http.get('*/merchants/:id/outlets/:outlet/qr', () =>
        HttpResponse.json({
          success: true,
          data: {
            version: 1,
            merchantId: '20000000-0000-4000-8000-000000000999',
            outletId: oid,
            outletCode: outlet.code,
            issuedAt: 1,
            token: 'wrong.signed',
            signature: 'signed',
            algorithm: 'HMAC-SHA256',
          },
        }),
      ),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Xem QR' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByTitle('QR điểm bán do máy chủ cấp')).not.toBeInTheDocument()
  })

  it('executes 2-step PIN withdrawal to bank with bank selector and PIN confirmation', async () => {
    let submitted: Record<string, unknown> | undefined
    server.use(
      http.post('*/merchants/:id/settlements/withdraw', async ({ request }) => {
        submitted = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(
          {
            success: true,
            data: {
              settlement: {
                id: '50000000-0000-4000-8000-000000000001',
                merchantId: mid,
                mode: 'INSTANT_BANK',
                grossAmount: '200000',
                feeAmount: '0',
                netAmount: '200000',
                destination: 'MB Bank · STK 2300230956',
                status: 'COMPLETED',
                walletTransactionId: null,
                referenceId: 'msettle-1',
                note: null,
                createdAt: '2026-12-31T10:00:00Z',
              },
            },
          },
          { status: 201 },
        )
      }),
    )

    renderOverview()
    const openWithdrawBtn = await screen.findByRole('button', { name: 'Rút tiền ngay' })
    await waitFor(() => expect(openWithdrawBtn).toBeEnabled())
    fireEvent.click(openWithdrawBtn)

    // Step 1: Select bank account, choose MB Bank, enter STK & amount
    fireEvent.click(await screen.findByRole('button', { name: /Ngân hàng \(Napas 24\/7\)/i }))
    fireEvent.change(screen.getByLabelText('Chọn ngân hàng'), { target: { value: 'MB Bank' } })
    fireEvent.change(screen.getByLabelText('Số tài khoản ngân hàng'), { target: { value: '2300230956' } })
    fireEvent.change(screen.getByLabelText('Số tiền muốn rút (VND)'), { target: { value: '200000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Rút tiền' }))

    // Step 2: PIN confirmation step appears
    expect(await screen.findByText('Xác thực mã PIN giao dịch')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Mã PIN giao dịch (6 chữ số)'), { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận chuyển tiền' }))

    await waitFor(() =>
      expect(submitted).toEqual({
        amount: '200000',
        destinationType: 'BANK_ACCOUNT',
        bankName: 'MB Bank',
        bankAccount: '2300230956',
        pin: '123456',
      }),
    )
  })
})
