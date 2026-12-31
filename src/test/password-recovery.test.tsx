import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { AxiosError, AxiosHeaders } from 'axios'
import { server } from '@/mocks/server'
import { PasswordSecurityCard, SignInForm, SignUpForm, VerifyEmailPanel } from '@/features/auth'
import { MOCK_AUTH_USER as MOCK_USER } from '@/features/auth/fixtures/auth.fixtures'
import { useAuthStore } from '@/features/auth/stores/useAuthStore'
import { errorMessage } from '@/lib/apiResponse'

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  )
}

describe('Password recovery & change password by PIN', () => {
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

  it('opens ForgotPasswordDialog from SignInForm, requests email code, and resets password with 6-char alphanumeric code', async () => {
    let forgotEmail: string | undefined
    let resetPayload: { email?: string; code?: string; newPassword?: string; confirmNewPassword?: string } | undefined

    server.use(
      http.post('*/api/auth/forgot-password', async ({ request }) => {
        const body = (await request.json()) as { email?: string }
        forgotEmail = body.email
        return HttpResponse.json({
          success: true,
          data: { sent: true, expiresInSeconds: 600 }
        })
      }),
      http.post('*/api/auth/reset-password', async ({ request }) => {
        resetPayload = (await request.json()) as {
          email?: string
          code?: string
          newPassword?: string
          confirmNewPassword?: string
        }
        return HttpResponse.json({
          success: true,
          data: { reset: true }
        })
      })
    )

    renderWithQuery(<SignInForm onApproved={vi.fn()} />)

    const forgotBtn = screen.getByRole('button', { name: 'Quên mật khẩu?' })
    expect(forgotBtn).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Số điện thoại hoặc Tên đăng nhập'), {
      target: { value: '0912345678' }
    })
    expect(forgotBtn).toBeEnabled()

    fireEvent.click(forgotBtn)
    expect(await screen.findByLabelText('Địa chỉ email')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Địa chỉ email'), {
      target: { value: 'User.Test@gmail.com' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Gửi mã xác nhận' }))

    await waitFor(() => expect(forgotEmail).toBe('user.test@gmail.com'))
    expect(await screen.findByLabelText('Mã xác nhận (6 ký tự chữ & số)')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Mã xác nhận (6 ký tự chữ & số)'), {
      target: { value: 'a7k9m2' }
    })
    fireEvent.change(screen.getByLabelText('Mật khẩu mới'), {
      target: { value: 'NewPass@123' }
    })
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu mới'), {
      target: { value: 'NewPass@123' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Đặt lại mật khẩu' }))

    await waitFor(() =>
      expect(resetPayload).toEqual({
        email: 'user.test@gmail.com',
        code: 'A7K9M2',
        newPassword: 'NewPass@123',
        confirmNewPassword: 'NewPass@123'
      })
    )
  })

  it('shows PIN setup requirement in PasswordSecurityCard when hasPin is false', async () => {
    server.use(
      http.get('*/api/auth/pin/status', () =>
        HttpResponse.json({
          success: true,
          data: { hasPin: false, isLocked: false, remainingLockSeconds: 0 }
        })
      )
    )

    renderWithQuery(<PasswordSecurityCard />)

    expect(
      await screen.findByText(/Bạn cần thiết lập mã PIN giao dịch ở khung phía trên trước khi đổi mật khẩu\./)
    ).toBeInTheDocument()
  })

  it('allows changing password with only 6-digit PIN from PasswordSecurityCard when hasPin is true', async () => {
    let submitted: { pin?: string; newPassword?: string; confirmNewPassword?: string } | undefined

    server.use(
      http.get('*/api/auth/pin/status', () =>
        HttpResponse.json({
          success: true,
          data: { hasPin: true, isLocked: false, remainingLockSeconds: 0 }
        })
      ),
      http.post('*/api/auth/change-password', async ({ request }) => {
        submitted = (await request.json()) as {
          pin?: string
          newPassword?: string
          confirmNewPassword?: string
        }
        return HttpResponse.json({
          success: true,
          data: { changed: true }
        })
      })
    )

    renderWithQuery(<PasswordSecurityCard />)

    fireEvent.click(await screen.findByRole('button', { name: 'Đổi mật khẩu' }))
    fireEvent.change(screen.getByLabelText('Mã PIN giao dịch (6 chữ số)'), {
      target: { value: '123456' }
    })
    fireEvent.change(screen.getByLabelText('Mật khẩu mới'), {
      target: { value: 'NewSecret@123' }
    })
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu mới'), {
      target: { value: 'NewSecret@123' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu mật khẩu mới' }))

    await waitFor(() =>
      expect(submitted).toEqual({
        pin: '123456',
        newPassword: 'NewSecret@123',
        confirmNewPassword: 'NewSecret@123'
      })
    )
  })

  it('maps password reset error codes to Vietnamese messages', () => {
    const makeError = (code: string) =>
      new AxiosError(
        'Request failed',
        'ERR_BAD_REQUEST',
        { headers: new AxiosHeaders() },
        undefined,
        {
          status: 400,
          statusText: 'Bad Request',
          headers: {},
          config: { headers: new AxiosHeaders() },
          data: { success: false, error: { code, message: 'raw' } }
        }
      )

    expect(errorMessage(makeError('RESET_CODE_INVALID'))).toContain('Mã xác nhận không đúng')
    expect(errorMessage(makeError('RESET_CODE_EXPIRED'))).toContain('Mã xác nhận đã hết hạn')
    expect(errorMessage(makeError('RESET_CODE_TOO_MANY_ATTEMPTS'))).toContain('nhập sai mã xác nhận quá nhiều lần')
    expect(errorMessage(makeError('EMAIL_CODE_INVALID'))).toContain('Mã xác thực email không đúng')
    expect(errorMessage(makeError('EMAIL_CODE_EXPIRED'))).toContain('Mã xác thực email đã hết hạn')
    expect(errorMessage(makeError('EMAIL_CODE_TOO_MANY_ATTEMPTS'))).toContain('nhập sai mã xác thực quá nhiều lần')
    expect(errorMessage(makeError('SIGNUP_TOKEN_EXPIRED'))).toContain('Liên kết xác nhận tài khoản đã hết hạn')
    expect(errorMessage(makeError('EMAIL_DELIVERY_FAILED'))).toContain('Không thể gửi email xác nhận')
  })

  it('submits SignUpForm, shows check-Gmail state, and VerifyEmailPanel confirms token to create account', async () => {
    let signUpPayload: Record<string, unknown> | undefined
    let verifiedToken: string | undefined
    const onRegistered = vi.fn()
    const onGoSignIn = vi.fn()

    server.use(
      http.post('*/api/auth/signup', async ({ request }) => {
        signUpPayload = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({
          success: true,
          data: {
            pendingVerification: true,
            email: 'an.nguyen@gmail.com',
            expiresInSeconds: 900
          }
        })
      }),
      http.post('*/api/auth/signup/verify', async ({ request }) => {
        const body = (await request.json()) as { token?: string }
        verifiedToken = body.token
        return HttpResponse.json(
          {
            success: true,
            data: {
              user: { ...MOCK_USER, username: 'annguyen', email: 'an.nguyen@gmail.com' }
            }
          },
          { status: 201 }
        )
      })
    )

    renderWithQuery(<SignUpForm onRegistered={onRegistered} />)

    fireEvent.change(screen.getByLabelText('Họ và tên đệm'), { target: { value: 'Nguyễn Văn' } })
    fireEvent.change(screen.getByLabelText('Tên'), { target: { value: 'An' } })
    fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: '0912345678' } })
    fireEvent.change(screen.getByLabelText('Địa chỉ Gmail'), { target: { value: 'An.Nguyen@gmail.com' } })
    fireEvent.change(screen.getByLabelText('Tên đăng nhập'), { target: { value: 'annguyen' } })
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'Password123' } })
    fireEvent.change(screen.getByLabelText('Nhập lại mật khẩu'), { target: { value: 'Password123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản ví' }))

    await waitFor(() =>
      expect(signUpPayload).toMatchObject({
        email: 'an.nguyen@gmail.com',
        username: 'annguyen',
        phone: '0912345678'
      })
    )
    expect(await screen.findByText('Kiểm tra hộp thư Gmail của bạn')).toBeInTheDocument()
    expect(onRegistered).not.toHaveBeenCalled()

    cleanup()

    renderWithQuery(
      <VerifyEmailPanel
        token="abcdef0123456789abcdef0123456789"
        onGoSignIn={onGoSignIn}
        onGoSignUp={vi.fn()}
      />
    )

    await waitFor(() => expect(verifiedToken).toBe('abcdef0123456789abcdef0123456789'))
    expect(await screen.findByText('Tạo tài khoản thành công!')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập ngay' }))
    expect(onGoSignIn).toHaveBeenCalledWith('annguyen')
  })

  it('highlights the exact invalid field in red when server returns field validation or duplicate error on SignUpForm', async () => {
    server.use(
      http.post('*/api/auth/signup', () =>
        HttpResponse.json(
          {
            success: false,
            error: {
              code: 'VALIDATION_ERROR',
              message: 'phone: Số điện thoại không hợp lệ',
              details: {
                fields: {
                  phone: 'Số điện thoại không hợp lệ'
                }
              }
            }
          },
          { status: 400 }
        )
      )
    )

    renderWithQuery(<SignUpForm onRegistered={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('Họ và tên đệm'), { target: { value: 'Nguyễn Văn' } })
    fireEvent.change(screen.getByLabelText('Tên'), { target: { value: 'An' } })
    fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: '0912345678' } })
    fireEvent.change(screen.getByLabelText('Địa chỉ Gmail'), { target: { value: 'an.nguyen@gmail.com' } })
    fireEvent.change(screen.getByLabelText('Tên đăng nhập'), { target: { value: 'annguyen' } })
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'Password123' } })
    fireEvent.change(screen.getByLabelText('Nhập lại mật khẩu'), { target: { value: 'Password123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản ví' }))

    expect(await screen.findByText('Số điện thoại không hợp lệ')).toBeInTheDocument()
    expect(screen.getByLabelText('Số điện thoại')).toHaveAttribute('aria-invalid', 'true')
  })
})
