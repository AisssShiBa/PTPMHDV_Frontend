// @vitest-environment jsdom

import type { ChangeEvent, ReactNode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@finvault/api-client'
import { UtilitiesScreen } from './UtilitiesScreen'
import type { UtilityOrderDto } from './utility.schema'

const mocks = vi.hoisted(() => ({
  createOrder: vi.fn(),
  getPaymentAmount: vi.fn(),
  useUtilityOrder: vi.fn(),
  verifyPin: vi.fn(),
  confirmPayment: vi.fn(),
  getPayment: vi.fn(),
  getOrder: vi.fn(),
}))

type TestButtonProps = { label: string; disabled?: boolean; loading?: boolean; onPress?: () => void }
type TestScreenProps = { header?: ReactNode; children?: ReactNode; footer?: ReactNode; testID?: string }

vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
  deleteItemAsync: vi.fn(async () => undefined),
}))

vi.mock('react-native', async () => {
  const React = await import('react')
  const View = ({ children }: { children?: ReactNode }) => React.createElement('div', null, children)
  const Text = ({ children, accessibilityRole }: { children?: ReactNode; accessibilityRole?: string }) =>
    React.createElement('span', accessibilityRole ? { role: accessibilityRole } : null, children)
  const TextInput = ({
    accessibilityLabel,
    value,
    secureTextEntry,
    onChangeText,
  }: {
    accessibilityLabel?: string
    value?: string
    secureTextEntry?: boolean
    onChangeText?: (value: string) => void
  }) => React.createElement('input', {
    'aria-label': accessibilityLabel,
    type: secureTextEntry ? 'password' : 'text',
    value,
    onChange: (event: ChangeEvent<HTMLInputElement>) => onChangeText?.(event.currentTarget.value),
  })
  const Pressable = ({
    children,
    accessibilityLabel,
    disabled,
    onPress,
  }: {
    children?: ReactNode
    accessibilityLabel?: string
    disabled?: boolean
    onPress?: () => void
  }) => React.createElement('button', { 'aria-label': accessibilityLabel, disabled, onClick: onPress }, children)
  const Modal = ({ visible, children }: { visible?: boolean; children?: ReactNode }) =>
    visible ? React.createElement('div', null, children) : null
  const Icon = () => null

  return {
    ActivityIndicator: Icon,
    Modal,
    Pressable,
    ScrollView: View,
    StyleSheet: { create: <T,>(styles: T) => styles, hairlineWidth: 1 },
    Text,
    TextInput,
    View,
  }
})

vi.mock('lucide-react-native', () => ({
  Armchair: () => null,
  ArrowLeft: () => null,
  ArrowLeftRight: () => null,
  BadgePercent: () => null,
  Bus: () => null,
  Calendar: () => null,
  Check: () => null,
  CheckCircle2: () => null,
  Clock: () => null,
  Clock3: () => null,
  Delete: () => null,
  Droplets: () => null,
  Film: () => null,
  Gift: () => null,
  ReceiptText: () => null,
  Search: () => null,
  ShieldCheck: () => null,
  Smartphone: () => null,
  Tag: () => null,
  Ticket: () => null,
  Train: () => null,
  Wifi: () => null,
  X: () => null,
  Zap: () => null,
}))

vi.mock('../../components/Button', async () => {
  const React = await import('react')
  return {
    Button: ({ label, disabled, loading, onPress }: TestButtonProps) =>
      React.createElement('button', { disabled: disabled || loading, onClick: onPress }, label),
  }
})

vi.mock('../../components/Screen', async () => {
  const React = await import('react')
  return {
    Screen: ({ header, children, footer, testID }: TestScreenProps) =>
      React.createElement('main', { 'data-testid': testID }, header, children, footer),
  }
})

vi.mock('../../components/ScreenHeader', async () => {
  const React = await import('react')
  return { ScreenHeader: ({ title }: { title: string }) => React.createElement('h1', null, title) }
})

vi.mock('../../components/PreviewLayout', () => ({
  PreviewCard: () => null,
  PreviewLayout: () => null,
  PreviewRows: () => null,
}))

vi.mock('../../components/PreviewResult', () => ({ PreviewResult: () => null }))
vi.mock('../../components/PreviewScenario', () => ({ PreviewScenario: () => null }))

vi.mock('../../lib/api', () => ({
  api: {
    http: { get: mocks.getOrder },
    pin: { verify: mocks.verifyPin },
    payments: { confirm: mocks.confirmPayment, getById: mocks.getPayment },
  },
}))

vi.mock('./useUtilityOrder', () => ({
  normalizeVndAmount: (amount: string) => amount.replace(/\.00$/, ''),
  useUtilityOrder: mocks.useUtilityOrder,
}))

const makeOrder = (discountAmount = '3000', status = 'PENDING_PAYMENT'): UtilityOrderDto => ({
  orderId: '00000000-0000-4000-8000-000000000001',
  type: 'TELCO_TOPUP',
  status,
  amount: '100000',
  discountAmount,
  target: '0912345678',
  paymentId: '00000000-0000-4000-8000-000000000002',
  createdAt: '2026-12-02T12:00:00Z',
  updatedAt: '2026-12-02T12:00:00Z',
})

afterEach(cleanup)

beforeEach(() => {
  vi.clearAllMocks()
  mocks.createOrder.mockResolvedValue(makeOrder())
  mocks.getPaymentAmount.mockResolvedValue({ amount: '97000', mismatched: false })
  mocks.useUtilityOrder.mockReturnValue({
    createOrder: mocks.createOrder,
    getPaymentAmount: mocks.getPaymentAmount,
    order: null,
    poll: vi.fn(),
    refreshOrder: vi.fn(),
  })
  mocks.verifyPin.mockResolvedValue({ transactionToken: 'one-time-token', expiresIn: 60 })
  mocks.confirmPayment.mockResolvedValue({ status: 'SUCCESS' })
  mocks.getPayment.mockResolvedValue({ status: 'SUCCESS', amount: '97000' })
  mocks.getOrder.mockResolvedValue({ data: { success: true, data: makeOrder('3000', 'SUCCESS') } })
})

async function enterPinDigits() {
  for (const digit of ['1', '2', '3', '4', '5', '6']) {
    fireEvent.click(await screen.findByRole('button', { name: `Số ${digit}` }))
  }
}

async function openPaymentForm(onOpenOrderResult = vi.fn()) {
  render(<UtilitiesScreen view="phone" ownerId="owner-1" onOpenOrderResult={onOpenOrderResult} />)
  fireEvent.change(screen.getByLabelText('Số điện thoại nạp'), { target: { value: '0912345678' } })
  fireEvent.click(screen.getByRole('button', { name: 'Thanh toán và nhập PIN' }))
  await screen.findByText('Chiết khấu từ máy chủ')
  fireEvent.click(await screen.findByRole('button', { name: 'Thanh toán 97.000 ₫ và nhập PIN' }))
  await enterPinDigits()
  return onOpenOrderResult
}

describe('live utility confirmation safety', () => {
  it('shows an inline Vietnamese phone validation message only for invalid phone input', () => {
    render(<UtilitiesScreen view="phone" ownerId="owner-1" />)
    fireEvent.change(screen.getByLabelText('Số điện thoại nạp'), { target: { value: '123456789' } })
    expect(screen.getByText('Số điện thoại không hợp lệ. Nhập số di động Việt Nam dạng 0… hoặc +84…')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Số điện thoại nạp'), { target: { value: '0912345678' } })
    expect(screen.queryByText('Số điện thoại không hợp lệ. Nhập số di động Việt Nam dạng 0… hoặc +84…')).toBeNull()
  })

  it.each([
    ['3000', '3.000 ₫'],
    ['7000', '7.000 ₫'],
  ])('renders server-provided discount %s as %s in the live form', async (discountAmount, expected) => {
    mocks.createOrder.mockResolvedValue(makeOrder(discountAmount))
    render(<UtilitiesScreen view="phone" ownerId="owner-1" />)
    fireEvent.change(screen.getByLabelText('Số điện thoại nạp'), { target: { value: '0912345678' } })
    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán và nhập PIN' }))

    expect(await screen.findByText(expected)).toBeTruthy()
    expect(screen.queryByText(/3%/)).toBeNull()
  })

  it('clears PIN after success and routes the order result once', async () => {
    const onOpenOrderResult = await openPaymentForm()
    const confirmButton = screen.getAllByRole('button', { name: 'Xác nhận PIN' }).at(-1)
    expect(confirmButton).toBeTruthy()
    fireEvent.click(confirmButton!)

    await waitFor(() => expect(onOpenOrderResult).toHaveBeenCalledTimes(1))
    expect(onOpenOrderResult).toHaveBeenCalledWith('00000000-0000-4000-8000-000000000001')
    expect(screen.queryByDisplayValue('123456')).toBeNull()
    expect(mocks.confirmPayment).toHaveBeenCalledTimes(1)
  })

  it('keeps a failed PIN editable, clears the input, and skips status reads', async () => {
    mocks.verifyPin.mockRejectedValue(new ApiError(401, 'PIN_INVALID', 'invalid pin'))
    await openPaymentForm()
    const confirmButton = screen.getAllByRole('button', { name: 'Xác nhận PIN' }).at(-1)
    fireEvent.click(confirmButton!)

    expect(await screen.findAllByText('Mã PIN không đúng. Vui lòng nhập lại.')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Xác nhận PIN' }).hasAttribute('disabled')).toBe(true)
    expect(mocks.confirmPayment).not.toHaveBeenCalled()
    expect(mocks.getPayment).not.toHaveBeenCalled()
    expect(mocks.getOrder).not.toHaveBeenCalled()
  })

  it('reconciles an unknown result with GET only and never confirms or creates a second order', async () => {
    const onOpenOrderResult = vi.fn()
    mocks.confirmPayment.mockRejectedValueOnce(new ApiError(0, 'TIMEOUT', 'timeout', undefined, undefined, true))
    mocks.getPayment.mockRejectedValueOnce(new Error('offline'))
    mocks.getOrder.mockRejectedValueOnce(new Error('offline'))
    await openPaymentForm(onOpenOrderResult)
    const confirmButton = screen.getAllByRole('button', { name: 'Xác nhận PIN' }).at(-1)
    fireEvent.click(confirmButton!)

    expect(await screen.findByText(/Đang xác minh kết quả/)).toBeTruthy()
    expect(screen.queryByDisplayValue('123456')).toBeNull()
    expect(mocks.confirmPayment).toHaveBeenCalledTimes(1)
    expect(mocks.createOrder).toHaveBeenCalledTimes(1)
    expect(onOpenOrderResult).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra lại kết quả' }))
    await waitFor(() => expect(onOpenOrderResult).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra lại kết quả' }))
    await waitFor(() => expect(mocks.getPayment).toHaveBeenCalledTimes(3))

    expect(onOpenOrderResult).toHaveBeenCalledTimes(1)
    expect(mocks.confirmPayment).toHaveBeenCalledTimes(1)
    expect(mocks.createOrder).toHaveBeenCalledTimes(1)
  })
})
