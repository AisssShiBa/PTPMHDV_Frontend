import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { UtilitiesWorkspace } from '@/features/utilities'
import { useAuthStore } from '@/features/auth'
import { server } from '@/mocks/server'

function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  )
}

describe('UtilitiesWorkspace Travel Booking (TRAIN / BUS / MOVIE)', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: {
        id: 'user-travel-1',
        username: 'khoa_travel',
        email: 'khoa@finvault.vn',
        phone: '0912345678',
        firstName: 'Khoa',
        lastName: 'Huỳnh',
        role: 'USER',
        kycTier: 1,
        balance: '5000000',
        createdAt: '2026-01-01T00:00:00Z'
      },
      accessToken: 'mock-access-token',
      loading: false
    })
  })

  it('switches to Travel tab, loads simulated routes, and submits booking', async () => {
    const user = userEvent.setup()
    const captured: { body: Record<string, unknown> | null; key: string | null } = {
      body: null,
      key: null
    }

    server.use(
      http.get('*/api/wallets/me', () =>
        HttpResponse.json({
          success: true,
          data: {
            id: 1,
            userId: 'user-travel-1',
            balance: '5000000',
            heldBalance: '0',
            availableBalance: '5000000',
            currency: 'VND',
            status: 'ACTIVE'
          }
        })
      ),
      http.get('*/api/utilities/travel/routes', ({ request }) => {
        const kind = new URL(request.url).searchParams.get('kind') || 'TRAIN'
        if (kind === 'MOVIE') {
          return HttpResponse.json({
            success: true,
            data: [
              {
                routeCode: 'MOV-Q1-1930',
                kind: 'MOVIE',
                operator: 'Địa Đạo: Mặt Trời Trong Bóng Tối (Mô phỏng)',
                from: 'FinCinema Quận 1 (TP.HCM)',
                to: 'Phòng 03 - 2D Phụ đề',
                departTime: '19:30',
                arriveTime: '21:45',
                seatOrClass: 'Ghế VIP',
                price: '110000'
              }
            ]
          })
        }
        return HttpResponse.json({
          success: true,
          data: [
            {
              routeCode: 'TRN-HP1-HAN-HPH',
              kind: 'TRAIN',
              operator: 'Đường sắt Việt Nam - Tàu HP1 (Mô phỏng)',
              from: 'Hà Nội (Ga Hà Nội)',
              to: 'Hải Phòng (Ga Hải Phòng)',
              departTime: '06:00',
              arriveTime: '08:25',
              seatOrClass: 'Ngồi mềm điều hòa',
              price: '120000'
            }
          ]
        })
      }),
      http.get('*/api/utilities/travel/bookings', () =>
        HttpResponse.json({ success: true, data: [] })
      ),
      http.post('*/api/utilities/travel/bookings', async ({ request }) => {
        captured.key = request.headers.get('Idempotency-Key')
        captured.body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({
          success: true,
          data: {
            id: 'book-1',
            paymentId: 'pay-book-1',
            bookingCode: 'FV-MOV-AABBCC',
            kind: 'MOVIE',
            status: 'PENDING_PAYMENT',
            operator: 'Địa Đạo: Mặt Trời Trong Bóng Tối (Mô phỏng)',
            routeCode: 'MOV-Q1-1930',
            from: 'FinCinema Quận 1 (TP.HCM)',
            to: 'Phòng 03 - 2D Phụ đề',
            departDate: '2026-12-28',
            departTime: '19:30',
            arriveTime: '21:45',
            passengerName: 'Huỳnh Khoa',
            passengerPhone: '0912345678',
            seatOrClass: 'Ghế VIP (x2)',
            seatCount: 2,
            amount: '220000',
            discountAmount: '0',
            finalAmount: '220000',
            voucherCode: null,
            failureReason: null,
            bookedAt: '2026-12-27T00:30:00Z'
          }
        })
      })
    )

    renderWithProviders(<UtilitiesWorkspace />)

    const travelTab = await screen.findByRole('button', { name: /Đặt vé \(Tàu \/ Xe \/ Phim\)/i })
    await user.click(travelTab)

    expect(await screen.findByText('Đặt vé mô phỏng')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Vé xem phim/i }))

    const movieBtn = await screen.findByRole('button', { name: /Địa Đạo/i })
    await user.click(movieBtn)

    await user.type(screen.getByLabelText(/Họ tên/i), 'Huỳnh Khoa')
    await user.click(screen.getByRole('button', { name: '2' }))

    const payBtn = screen.getByRole('button', { name: /Thanh toán ngay/i })
    await user.click(payBtn)

    await waitFor(() => {
      expect(captured.body).not.toBeNull()
    })
    expect(captured.key).toBeTruthy()
    expect(captured.body?.kind).toBe('MOVIE')
    expect(captured.body?.routeCode).toBe('MOV-Q1-1930')
    expect(captured.body?.seatCount).toBe(2)
    expect(await screen.findByText(/Xác thực mã PIN đặt vé/i)).toBeInTheDocument()
  })
})
