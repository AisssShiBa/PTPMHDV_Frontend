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

describe('UtilitiesWorkspace Travel Booking (BUS / TRAIN / MOVIE + SeatMap)', () => {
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

  it('searches routes, renders seat map with occupied seats, selects seats, and submits booking', async () => {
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
        const kind = new URL(request.url).searchParams.get('kind') || 'BUS'
        if (kind === 'MOVIE') {
          return HttpResponse.json({
            success: true,
            data: [
              {
                routeCode: 'MOV-Q1-1930',
                kind: 'MOVIE',
                seatLayout: 'CINEMA_HALL',
                operator: 'Địa Đạo: Mặt Trời Trong Bóng Tối (Mô phỏng)',
                from: 'FinCinema Quận 1 (TP. HCM)',
                to: 'Phòng 05 - 2D Phụ đề',
                departTime: '19:30',
                arriveTime: '21:45',
                seatOrClass: 'Ghế rạp chiếu phim',
                price: '110000'
              }
            ]
          })
        }
        return HttpResponse.json({
          success: true,
          data: [
            {
              routeCode: 'BUS-PT-QN-SGN',
              kind: 'BUS',
              seatLayout: 'BUS_DOUBLE_DECKER',
              operator: 'FinBus Express - Giường nằm (Mô phỏng)',
              from: 'Quảng Nam',
              to: 'TP. Hồ Chí Minh',
              departTime: '16:30',
              arriveTime: '07:15 (+1)',
              seatOrClass: 'Giường nằm 34 chỗ VIP',
              price: '420000'
            }
          ]
        })
      }),
      http.get('*/api/utilities/travel/seats', () =>
        HttpResponse.json({ success: true, data: { occupiedSeats: ['A05', 'F06'] } })
      ),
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
            from: 'FinCinema Quận 1 (TP. HCM)',
            to: 'Phòng 05 - 2D Phụ đề',
            departDate: '2026-12-28',
            departTime: '19:30',
            arriveTime: '21:45',
            passengerName: 'Huỳnh Khoa',
            passengerPhone: '0912345678',
            seatOrClass: 'E05, E06',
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

    expect(await screen.findByText('Màn hình')).toBeInTheDocument()
    const occupiedSeat = await screen.findByRole('button', { name: 'Ghế F06' })
    expect(occupiedSeat).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Ghế E05' }))
    await user.click(screen.getByRole('button', { name: 'Ghế E06' }))

    await user.type(screen.getByLabelText(/Họ tên/i), 'Huỳnh Khoa')

    const payBtn = screen.getByRole('button', { name: /Thanh toán ngay/i })
    await user.click(payBtn)

    await waitFor(() => {
      expect(captured.body).not.toBeNull()
    })
    expect(captured.key).toBeTruthy()
    expect(captured.body?.kind).toBe('MOVIE')
    expect(captured.body?.selectedSeats).toEqual(['E05', 'E06'])
    expect(captured.body?.seatCount).toBe(2)
    expect(await screen.findByText(/Xác thực mã PIN đặt vé/i)).toBeInTheDocument()
  })
})
