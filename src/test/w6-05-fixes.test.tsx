import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { server } from '@/mocks/server'
import { AdminMerchantManager } from '@/features/admin'
import { PinModal, PinSecurityCard } from '@/features/auth'
import { MOCK_AUTH_USER as MOCK_USER } from '@/features/auth/fixtures/auth.fixtures'
import { useAuthStore } from '@/features/auth/stores/useAuthStore'

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  )
}

describe('W6-05 fixes: Admin Merchant & PIN Setup', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: { ...MOCK_USER, id: '10000000-0000-4000-8000-000000000001' },
      accessToken: 'synthetic-token',
      initialized: true
    })
  })

  afterEach(() => {
    cleanup()
    useAuthStore.getState().clearState()
  })

  it('lists pending merchants and approves one through /api/admin/merchants/:id/review', async () => {
    let reviewedStatus: string | undefined
    let currentStatus: 'PENDING' | 'APPROVED' = 'PENDING'
    server.use(
      http.get('*/api/admin/merchants', () =>
        HttpResponse.json({
          success: true,
          data: {
            content:
              currentStatus === 'PENDING'
                ? [
                    {
                      id: 'm-1',
                      ownerId: 'u-1',
                      businessName: 'Highlands Coffee Demo',
                      taxId: '0101234567',
                      bankAccount: '9999888877',
                      status: currentStatus,
                      createdAt: '2026-12-18T10:00:00.000Z',
                      updatedAt: '2026-12-18T10:00:00.000Z'
                    }
                  ]
                : [],
            page: 1,
            limit: 10,
            totalElements: currentStatus === 'PENDING' ? 1 : 0,
            totalPages: 1
          }
        })
      ),
      http.post('*/api/admin/merchants/m-1/review', async ({ request }) => {
        const body = (await request.json()) as { status?: string }
        reviewedStatus = body.status
        currentStatus = 'APPROVED'
        return HttpResponse.json({
          success: true,
          data: {
            id: 'm-1',
            ownerId: 'u-1',
            businessName: 'Highlands Coffee Demo',
            taxId: '0101234567',
            bankAccount: '9999888877',
            status: 'APPROVED',
            createdAt: '2026-12-18T10:00:00.000Z',
            updatedAt: '2026-12-18T10:01:00.000Z'
          }
        })
      })
    )

    renderWithQuery(<AdminMerchantManager />)
    expect(await screen.findByText('Highlands Coffee Demo')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Chi tiết' }))
    fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }))

    await waitFor(() => expect(reviewedStatus).toBe('APPROVED'))
  })

  it('allows setting up a PIN from Profile PinSecurityCard when hasPin is false', async () => {
    let hasPin = false
    let submittedPin: string | undefined
    server.use(
      http.get('*/api/auth/pin/status', () =>
        HttpResponse.json({
          success: true,
          data: { hasPin, isLocked: false, remainingLockSeconds: 0 }
        })
      ),
      http.post('*/api/auth/pin/setup', async ({ request }) => {
        const body = (await request.json()) as { pin?: string; confirmPin?: string }
        submittedPin = body.pin
        hasPin = true
        return HttpResponse.json({
          success: true,
          data: { message: 'Thiết lập mã PIN thành công' }
        })
      })
    )

    renderWithQuery(<PinSecurityCard />)
    expect(await screen.findByLabelText('Mã PIN mới (6 chữ số)')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Mã PIN mới (6 chữ số)'), { target: { value: '123456' } })
    fireEvent.change(screen.getByLabelText('Xác nhận mã PIN'), { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Thiết lập mã PIN' }))

    await waitFor(() => expect(submittedPin).toBe('123456'))
    expect(await screen.findByText('Đã thiết lập')).toBeInTheDocument()
  })

  it('switches PinModal to setup mode on PIN_NOT_SETUP and returns to verify mode after setup', async () => {
    let setupCalled = false
    const onSuccess = vi.fn()
    server.use(
      http.post('*/api/auth/pin/verify', () => {
        if (!setupCalled) {
          return HttpResponse.json(
            {
              success: false,
              error: { code: 'PIN_NOT_SETUP', message: 'Chưa thiết lập mã PIN.' }
            },
            { status: 400 }
          )
        }
        return HttpResponse.json({
          success: true,
          data: { transactionToken: 'txn_after_setup', expiresIn: 60 }
        })
      }),
      http.post('*/api/auth/pin/setup', () => {
        setupCalled = true
        return HttpResponse.json({
          success: true,
          data: { message: 'Thiết lập mã PIN thành công' }
        })
      })
    )

    renderWithQuery(
      <PinModal open paymentId="pay-1" amount="50000" onSuccess={onSuccess} />
    )

    for (let i = 0; i < 6; i++) {
      fireEvent.change(screen.getByLabelText(`Chữ số PIN ${i + 1}`), { target: { value: String(i + 1) } })
    }

    expect(await screen.findByText('Thiết lập mã PIN giao dịch')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Mã PIN mới (6 chữ số)'), { target: { value: '123456' } })
    fireEvent.change(screen.getByLabelText('Xác nhận mã PIN'), { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu mã PIN & tiếp tục' }))

    expect(await screen.findByLabelText('Chữ số PIN 1')).toBeInTheDocument()
    for (let i = 0; i < 6; i++) {
      fireEvent.change(screen.getByLabelText(`Chữ số PIN ${i + 1}`), { target: { value: String(i + 1) } })
    }

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith('txn_after_setup'))
  })
})

