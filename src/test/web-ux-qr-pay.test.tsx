import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { server } from '@/mocks/server'
import { PinModal } from '@/features/auth'
import { useAuthStore } from '@/features/auth/stores/useAuthStore'
import { MOCK_AUTH_USER } from '@/features/auth/fixtures/auth.fixtures'
import { HeaderSearchBar } from '@/layouts/HeaderSearchBar'
import { WalletTransactions } from '@/features/wallet'
import { UtilitiesWorkspace } from '@/features/utilities'
import { detectTelcoCarrier, savePaidBill, saveRecentTopupPhone } from '@/features/utilities/recentStorage'
import { parseScannedQrPayload } from '../../apps/mobile/src/features/qr/qrParser'

let client: QueryClient

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  window.localStorage.clear()
  useAuthStore.setState({
    user: { ...MOCK_AUTH_USER, id: 'user-test-1', phone: '0912345678' },
    accessToken: 'synthetic-token',
    initialized: true
  })
})

afterEach(() => {
  cleanup()
  client.clear()
  vi.restoreAllMocks()
})

function renderWithQuery(ui: React.ReactElement) {
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>
  )
}

describe('PIN setup virtual keypad and Web-to-Mobile QR approval', () => {
  it('allows entering both setup PIN fields using the 0-9 on-screen keypad', async () => {
    let submittedPin = ''
    const onSuccess = vi.fn()

    server.use(
      http.post('*/api/auth/pin/verify', ({ request }) => {
        void request
        if (!submittedPin) {
          return HttpResponse.json(
            { success: false, error: { code: 'PIN_NOT_SETUP', message: 'Chưa có PIN' } },
            { status: 400 }
          )
        }
        return HttpResponse.json({
          success: true,
          data: { transactionToken: 'txn-ok', expiresIn: 60 }
        })
      }),
      http.post('*/api/auth/pin/setup', async ({ request }) => {
        const body = (await request.json()) as { pin: string; confirmPin: string }
        submittedPin = body.pin
        return HttpResponse.json({ success: true, data: { message: 'OK' } })
      })
    )

    renderWithQuery(<PinModal open paymentId="pay-1" amount="50000" onSuccess={onSuccess} />)

    for (let i = 0; i < 6; i++) {
      fireEvent.change(screen.getByLabelText(`Chữ số PIN ${i + 1}`), {
        target: { value: String(i + 1) }
      })
    }

    expect(await screen.findByText('Thiết lập mã PIN giao dịch')).toBeInTheDocument()

    for (const digit of ['1', '3', '5', '7', '9', '0']) {
      fireEvent.click(screen.getByRole('button', { name: digit }))
    }
    expect(screen.getByLabelText('Mã PIN mới (6 chữ số)')).toHaveValue('135790')

    for (const digit of ['1', '3', '5', '7', '9', '0']) {
      fireEvent.click(screen.getByRole('button', { name: digit }))
    }
    expect(screen.getByLabelText('Xác nhận mã PIN')).toHaveValue('135790')

    fireEvent.click(screen.getByRole('button', { name: 'Lưu mã PIN & tiếp tục' }))
    await waitFor(() => expect(submittedPin).toBe('135790'))
    expect(await screen.findByLabelText('Chữ số PIN 1')).toBeInTheDocument()
  })

  it('switches PinModal to QR mode and completes when mobile confirms payment on backend', async () => {
    let pollCount = 0
    const onRemoteSettled = vi.fn()

    server.use(
      http.get('*/api/payments/11111111-1111-4111-8111-111111111111', () => {
        pollCount += 1
        return HttpResponse.json({
          success: true,
          data: {
            id: '11111111-1111-4111-8111-111111111111',
            amount: '50000',
            status: pollCount >= 2 ? 'SUCCESS' : 'PENDING',
            type: 'WALLET_TRANSFER',
            createdAt: '2026-12-22T00:00:00Z'
          }
        })
      })
    )

    renderWithQuery(
      <PinModal
        open
        paymentId="11111111-1111-4111-8111-111111111111"
        amount="50000"
        onSuccess={vi.fn()}
        qrApproval={{
          label: 'Chuyển 50.000 đ tới AN',
          onRemoteSettled
        }}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: /Quét QR trên App/i }))
    expect(await screen.findByRole('img', { name: /Mã QR xác nhận thanh toán FinVault/i })).toBeInTheDocument()

    await waitFor(() => expect(onRemoteSettled).toHaveBeenCalledWith('SUCCESS'), {
      timeout: 6000
    })
  })
})

describe('Header search bar & transactions query parameter', () => {
  it('filters services without diacritics and navigates to matching service or transaction search', async () => {
    server.use(
      http.get('*/api/wallets/me/ledger', () =>
        HttpResponse.json({
          success: true,
          data: {
            items: [
              {
                id: 'txn-1',
                direction: 'DEBIT',
                transferType: 'P2P_TRANSFER',
                amount: '50000',
                balanceAfter: '950000',
                createdAt: '2026-12-22T10:00:00Z',
                note: 'Chuyen tien an trua',
                referenceId: 'PAY-ABC-123'
              },
              {
                id: 'txn-2',
                direction: 'CREDIT',
                transferType: 'TOPUP',
                amount: '100000',
                balanceAfter: '1000000',
                createdAt: '2026-12-22T09:00:00Z',
                note: 'Nap vi VNPAY',
                referenceId: 'NAP57BA8D72'
              }
            ],
            nextCursor: null
          }
        })
      )
    )

    renderWithQuery(
      <MemoryRouter initialEntries={['/app']}>
        <HeaderSearchBar />
        <Routes>
          <Route path="/app" element={<div>Trang tổng quan</div>} />
          <Route path="/app/transfer" element={<div>Trang chuyển tiền</div>} />
          <Route path="/app/transactions" element={<WalletTransactions />} />
        </Routes>
      </MemoryRouter>
    )

    const input = screen.getByLabelText('Tìm giao dịch, dịch vụ')
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'chuyen tien' } })

    expect(await screen.findByText('Chuyển tiền P2P')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Chuyển tiền P2P'))
    expect(await screen.findByText('Trang chuyển tiền')).toBeInTheDocument()

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'NAP57BA8D72' } })
    fireEvent.click(await screen.findByText(/Tìm “NAP57BA8D72” trong Lịch sử giao dịch/))

    expect(await screen.findByText('Nạp tiền vào ví')).toBeInTheDocument()
    expect(screen.queryByText(/Chuyen tien an trua/)).not.toBeInTheDocument()
  })
})

describe('Utilities carrier detection, saved bills/phones, and guide', () => {
  it('detects Vietnamese mobile carriers and supports saved bills & sample guide', async () => {
    expect(detectTelcoCarrier('0987654321')?.name).toBe('Viettel')
    expect(detectTelcoCarrier('0794320572')?.name).toBe('MobiFone')
    expect(detectTelcoCarrier('0912345678')?.name).toBe('VinaPhone')

    saveRecentTopupPhone('user-test-1', '0987654321')
    savePaidBill('user-test-1', {
      provider: 'WATER',
      customerCode: 'WATER0001',
      customerName: 'Nguyễn Văn An'
    })

    let lastLookup: { provider: string | null; code: string | null } = { provider: null, code: null }

    server.use(
      http.get('*/api/wallets/me', () =>
        HttpResponse.json({
          success: true,
          data: { id: 'w1', availableBalance: '500000', balance: '500000', heldBalance: '0', status: 'ACTIVE' }
        })
      ),
      http.get('*/api/utilities/bills/lookup', ({ request }) => {
        const url = new URL(request.url)
        lastLookup = {
          provider: url.searchParams.get('provider'),
          code: url.searchParams.get('customerCode')
        }
        return HttpResponse.json({
          success: true,
          data: {
            provider: lastLookup.provider,
            customerCode: lastLookup.code,
            customerName: 'Nguyễn Văn An',
            amount: '120000',
            period: '2026-12-22-1200'
          }
        })
      })
    )

    renderWithQuery(<UtilitiesWorkspace />)

    expect(await screen.findByText('Số đã nạp gần đây')).toBeInTheDocument()
    expect(screen.getByText('VinaPhone')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán hóa đơn sinh hoạt' }))
    expect(screen.getByText('Hóa đơn đã lưu (bấm để tra nhanh kỳ mới)')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /WATER0001/ }))
    await waitFor(() => expect(lastLookup).toEqual({ provider: 'WATER', code: 'WATER0001' }))
    expect(await screen.findByText('Đã tìm thấy hóa đơn')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Xem hướng dẫn lấy mã KH/ }))
    expect(await screen.findByText('Hướng dẫn xem mã khách hàng')).toBeInTheDocument()
  })
})

describe('Mobile QR parser supports PAYMENT_APPROVAL payloads', () => {
  it('parses valid PAYMENT_APPROVAL QR payload and rejects malformed paymentId', () => {
    const valid = parseScannedQrPayload(
      JSON.stringify({
        kind: 'PAYMENT_APPROVAL',
        paymentId: '11111111-1111-4111-8111-111111111111',
        amount: '50000',
        title: 'Chuyển tiền Web'
      })
    )
    expect(valid).toEqual({
      kind: 'PAYMENT_APPROVAL',
      paymentId: '11111111-1111-4111-8111-111111111111',
      amount: '50000',
      title: 'Chuyển tiền Web'
    })

    const invalid = parseScannedQrPayload(
      JSON.stringify({ kind: 'PAYMENT_APPROVAL', paymentId: 'not-a-uuid' })
    )
    expect(invalid.kind).toBe('INVALID')
  })
})

