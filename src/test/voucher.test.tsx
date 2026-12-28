import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { AxiosError, type AxiosResponse } from 'axios'
import { server } from '@/mocks/server'
import { errorMessage, type ApiResponse } from '@/lib/apiResponse'
import {
  VouchersWorkspace,
  VoucherDashboardBanner,
  AdminVoucherManager,
  type AvailableVoucher,
  type UserVoucher,
  type AdminVoucher
} from '@/features/voucher'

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

function makeAxiosError(status: number, code: string) {
  return new AxiosError<ApiResponse<unknown>>(
    'Raw English Error',
    'ERR_BAD_REQUEST',
    undefined,
    undefined,
    {
      status,
      statusText: 'Bad Request',
      headers: {},
      config: {} as never,
      data: {
        success: false,
        error: { code, message: 'Raw backend message' }
      }
    } as AxiosResponse<ApiResponse<unknown>>
  )
}

const sampleAvailableVoucher: AvailableVoucher = {
  id: '11111111-1111-4111-8111-111111111111',
  code: 'CHAOBAN',
  title: 'Chào bạn mới - Giảm 10.000đ',
  discountType: 'FIXED',
  discountValue: '10000',
  maxDiscountAmount: null,
  minOrderAmount: '20000',
  applicableTypes: [],
  totalQuota: 500,
  usedCount: 50,
  remainingQuota: 450,
  perUserLimit: 1,
  startAt: '2026-01-01T00:00:00.000Z',
  endAt: '2027-12-31T23:59:59.000Z',
  status: 'ACTIVE',
  isClaimedByMe: false,
  claimedCountByMe: 0
}

const sampleUserVoucher: UserVoucher = {
  id: '22222222-2222-4222-8222-222222222222',
  userId: '33333333-3333-4333-8333-333333333333',
  voucherId: sampleAvailableVoucher.id,
  status: 'CLAIMED',
  paymentId: null,
  claimedAt: '2026-12-25T08:00:00.000Z',
  usedAt: null,
  voucher: sampleAvailableVoucher
}

const sampleAdminVoucher: AdminVoucher = {
  ...sampleAvailableVoucher,
  stats: {
    claimedCount: 12,
    reservedCount: 2,
    usedCount: 50,
    expiredCount: 1
  }
}

describe('Voucher Error Mapping [FE-08]', () => {
  it('maps all 8 backend voucher error codes to friendly Vietnamese messages', () => {
    const cases: Array<[number, string, string]> = [
      [404, 'VOUCHER_NOT_FOUND', 'Không tìm thấy mã voucher'],
      [400, 'VOUCHER_EXPIRED', 'hết hạn'],
      [409, 'VOUCHER_OUT_OF_QUOTA', 'hết lượt'],
      [409, 'VOUCHER_ALREADY_CLAIMED', 'đủ giới hạn'],
      [400, 'VOUCHER_MIN_ORDER_NOT_MET', 'giá trị tối thiểu'],
      [400, 'VOUCHER_NOT_APPLICABLE', 'không áp dụng'],
      [409, 'VOUCHER_IN_USE', 'đang được giữ'],
      [409, 'VOUCHER_CODE_ALREADY_EXISTS', 'đã tồn tại']
    ]

    for (const [status, code, expectedSubstring] of cases) {
      const msg = errorMessage(makeAxiosError(status, code))
      expect(msg).toContain(expectedSubstring)
      expect(msg).not.toContain('Raw backend message')
    }
  })
})

describe('VouchersWorkspace [FE-02]', () => {
  it('renders available vouchers, claims a voucher via POST /vouchers/:code/claim, and filters My Vouchers', async () => {
    const user = userEvent.setup()
    let claimed = false
    const requestedStatuses: Array<string | null> = []

    server.use(
      http.get('*/api/vouchers', () =>
        HttpResponse.json({
          success: true,
          data: [
            {
              ...sampleAvailableVoucher,
              isClaimedByMe: claimed,
              claimedCountByMe: claimed ? 1 : 0
            }
          ]
        })
      ),
      http.post('*/api/vouchers/:code/claim', ({ params }) => {
        expect(params.code).toBe('CHAOBAN')
        claimed = true
        return HttpResponse.json({ success: true, data: sampleUserVoucher }, { status: 201 })
      }),
      http.get('*/api/vouchers/me', ({ request }) => {
        const url = new URL(request.url)
        const status = url.searchParams.get('status')
        requestedStatuses.push(status)
        if (status === 'USED') {
          return HttpResponse.json({
            success: true,
            data: [{ ...sampleUserVoucher, status: 'USED', usedAt: '2026-12-25T10:00:00.000Z' }]
          })
        }
        return HttpResponse.json({
          success: true,
          data: status === 'CLAIMED' ? [sampleUserVoucher] : []
        })
      })
    )

    renderWithClient(<VouchersWorkspace />)

    await waitFor(() => {
      expect(screen.getByText('CHAOBAN')).toBeInTheDocument()
    })

    const claimBtn = screen.getByRole('button', { name: 'Lưu mã' })
    fireEvent.click(claimBtn)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Đã lưu' })).toBeDisabled()
    })

    await user.click(screen.getByRole('tab', { name: /Kho Voucher của tôi/i }))

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /Dùng ngay/i })).toHaveAttribute(
        'href',
        '/app/utilities'
      )
    })

    await user.click(screen.getByRole('button', { name: 'Đã dùng' }))
    await waitFor(() => {
      expect(requestedStatuses).toContain('USED')
    })
  })
})

describe('VoucherDashboardBanner [FE-03]', () => {
  it('shows usable CLAIMED voucher count and links to /app/vouchers', async () => {
    server.use(
      http.get('*/api/vouchers/me', () =>
        HttpResponse.json({
          success: true,
          data: [sampleUserVoucher, { ...sampleUserVoucher, id: '22222222-2222-4222-8222-222222222223' }]
        })
      )
    )

    renderWithClient(<VoucherDashboardBanner />)

    await waitFor(() => {
      expect(screen.getByText('2 mã giảm giá')).toBeInTheDocument()
    })
    expect(screen.getByRole('link', { name: /Mở Kho Voucher/i })).toHaveAttribute(
      'href',
      '/app/vouchers'
    )
  })
})

describe('AdminVoucherManager [FE-07]', () => {
  it('renders campaigns, creates a voucher, and toggles status via PATCH /admin/vouchers/:id/status', async () => {
    const user = userEvent.setup()
    let currentStatus: 'ACTIVE' | 'PAUSED' = 'ACTIVE'
    let createdPayload: Record<string, unknown> | null = null
    let patchedStatus: string | null = null

    server.use(
      http.get('*/api/admin/vouchers', () =>
        HttpResponse.json({
          success: true,
          data: [{ ...sampleAdminVoucher, status: currentStatus }]
        })
      ),
      http.post('*/api/admin/vouchers', async ({ request }) => {
        createdPayload = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(
          {
            success: true,
            data: { ...sampleAdminVoucher, id: '44444444-4444-4444-8444-444444444444', code: String(createdPayload.code) }
          },
          { status: 201 }
        )
      }),
      http.patch('*/api/admin/vouchers/:id/status', async ({ request }) => {
        const body = (await request.json()) as { status: 'ACTIVE' | 'PAUSED' }
        patchedStatus = body.status
        currentStatus = body.status
        return HttpResponse.json({
          success: true,
          data: { ...sampleAdminVoucher, status: currentStatus }
        })
      })
    )

    renderWithClient(<AdminVoucherManager />)

    await waitFor(() => {
      expect(screen.getByText('CHAOBAN')).toBeInTheDocument()
      expect(screen.getByText('Đã dùng: 50/500')).toBeInTheDocument()
    })

    // 1. Open Create Voucher dialog and submit
    await user.click(screen.getByRole('button', { name: /Tạo voucher mới/i }))
    await user.type(screen.getByLabelText('Mã voucher'), 'TET2027')
    await user.type(screen.getByLabelText('Tiêu đề chiến dịch'), 'Ưu đãi Tết 2027')
    await user.type(screen.getByLabelText(/Số tiền giảm/i), '25000')
    await user.click(screen.getByRole('button', { name: 'Tạo voucher' }))

    await waitFor(() => {
      expect(createdPayload).not.toBeNull()
      expect(createdPayload?.code).toBe('TET2027')
      expect(createdPayload?.discountValue).toBe('25000')
    })

    // 2. Toggle status ACTIVE -> PAUSED
    await user.click(screen.getByRole('button', { name: 'Tạm dừng' }))
    await waitFor(() => {
      expect(screen.getByText(/Tạm dừng voucher CHAOBAN/i)).toBeInTheDocument()
    })

    const confirmButtons = screen.getAllByRole('button', { name: 'Tạm dừng' })
    await user.click(confirmButtons[confirmButtons.length - 1])

    await waitFor(() => {
      expect(patchedStatus).toBe('PAUSED')
    })
  })
})
