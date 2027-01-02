import api from '@/lib/axios'
import { unwrap } from '@/lib/apiResponse'
import type { ApiResponse } from '@/lib/apiResponse'
import type { PinStatusResponse } from '@finvault/api-client'
import type { User, AuthSession } from '../types/auth.types'

export interface SignInPayload {
  username: string
  password: string
  platform?: 'web' | 'mobile'
}

export interface SignUpPayload {
  phone: string
  email: string
  password: string
  username: string
  firstName: string
  lastName: string
}

export interface SignUpPendingResponse {
  pendingVerification: true
  email: string
  expiresInSeconds?: number
}

export interface VerifySignUpEmailPayload {
  email: string
  code: string
}

export type SignUpResult = SignUpPendingResponse | User

export interface QrInitResponse {
  qrId: string
  nonce: string
  pollSecret: string
  expiresAt: string
  /** @deprecated Hỗ trợ tương thích ngược cho giao diện cũ */
  sessionId?: string
  /** @deprecated Hỗ trợ tương thích ngược cho giao diện cũ */
  qrToken?: string
}

export interface QrStatusResponse {
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  accessToken?: string
  user?: User
  expiresAt?: string
}

export interface ConfirmQrPayload {
  qrId: string
  nonce: string
}

export interface VerifyPinPayload {
  pin: string
  paymentId: string
  amount: string | number
}

export interface VerifyPinResponse {
  transactionToken: string
  expiresIn: number
}


export interface SetupPinPayload {
  pin: string
  confirmPin: string
}

export interface ChangePinPayload {
  oldPin: string
  newPin: string
  confirmNewPin: string
}

export interface ForgotPasswordPayload {
  email: string
}

export interface ForgotPasswordResponse {
  sent: boolean
  expiresInSeconds: number
}

export interface ResetPasswordPayload {
  email: string
  code: string
  newPassword: string
  confirmNewPassword: string
}

export interface ChangePasswordByPinPayload {
  pin: string
  newPassword: string
  confirmNewPassword: string
}

export const authApi = {
  /**
   * 1. Đăng nhập hệ thống bằng số điện thoại hoặc tên đăng nhập
   * Endpoint: POST /api/auth/signin
   */
  async signIn(payload: SignInPayload): Promise<AuthSession> {
    const res = await api.post<ApiResponse<AuthSession>>('/auth/signin', {
      username: payload.username.trim(),
      password: payload.password,
      platform: payload.platform || 'web'
    })
    return unwrap(res.data)
  },

  /**
   * 2. Đăng ký tài khoản người dùng mới (gửi email kèm nút Xác nhận tài khoản)
   * Endpoint: POST /api/auth/signup
   */
  async signUp(payload: SignUpPayload): Promise<SignUpResult> {
    const res = await api.post<ApiResponse<SignUpPendingResponse | { user: User } | User>>('/auth/signup', {
      phone: payload.phone.trim(),
      email: payload.email.trim().toLowerCase(),
      password: payload.password,
      username: payload.username.trim(),
      firstName: payload.firstName.trim(),
      lastName: payload.lastName.trim()
    })
    const data = unwrap(res.data)
    if (typeof data === 'object' && data !== null && 'pendingVerification' in data && data.pendingVerification) {
      return data
    }
    return (data as { user: User }).user || (data as User)
  },

  /**
   * 2b. Xác nhận mã 6 ký tự từ email để hoàn tất tạo tài khoản
   * Endpoint: POST /api/auth/signup/verify
   */
  async verifySignUpEmail(payload: VerifySignUpEmailPayload): Promise<User> {
    const res = await api.post<ApiResponse<{ user: User } | User>>('/auth/signup/verify', {
      email: payload.email.trim().toLowerCase(),
      code: payload.code.trim().toUpperCase()
    })
    const data = unwrap(res.data)
    return (data as { user: User }).user || (data as User)
  },

  /**
   * 3. Làm mới Access Token thông qua HTTP-Only cookie refreshToken
   * Endpoint: POST /api/auth/refresh
   */
  async refresh(): Promise<AuthSession> {
    const res = await api.post<ApiResponse<AuthSession>>('/auth/refresh', {})
    return unwrap(res.data)
  },

  /**
   * 4. Đăng xuất tài khoản & xóa cookie phiên làm việc
   * Endpoint: POST /api/auth/signout
   */
  async signOut(): Promise<void> {
    await api.post('/auth/signout', {})
  },

  /**
   * 5. Lấy thông tin chi tiết người dùng hiện tại
   * Endpoint: GET /api/users/me
   */
  async getMe(): Promise<User> {
    const res = await api.get<ApiResponse<User>>('/users/me')
    return unwrap(res.data)
  },

  /**
   * 6. Khởi tạo phiên quét mã QR Đăng nhập (Web)
   * Endpoint: POST /api/auth/qr-login/init
   * Khớp chính xác backend: trả về { qrId, nonce, pollSecret, expiresAt }
   * signal cho phép caller hủy request khi rời màn hoặc thay phiên QR.
   */
  async initQrLogin(signal?: AbortSignal): Promise<QrInitResponse> {
    const res = await api.post<ApiResponse<QrInitResponse>>('/auth/qr-login/init', {}, { signal })
    const data = unwrap(res.data)
    return {
      ...data,
      sessionId: data.qrId,
      qrToken: data.nonce
    }
  },

  /**
   * 7. Polling kiểm tra trạng thái phiên mã QR
   * Endpoint: GET /api/auth/qr-login/:id/status
   * Khớp chính xác backend: gửi pollSecret qua cả query parameter và header x-poll-secret
   * Truyền signal từ queryFn để hủy request khi query bị hủy.
   */
  async getQrStatus(qrId: string, pollSecret: string, signal?: AbortSignal): Promise<QrStatusResponse> {
    const res = await api.get<ApiResponse<QrStatusResponse>>(
      `/auth/qr-login/${encodeURIComponent(qrId)}/status`,
      {
        signal,
        params: { pollSecret },
        headers: { 'x-poll-secret': pollSecret }
      }
    )
    return unwrap(res.data)
  },

  /**
   * 8. Xác nhận đăng nhập QR (Dành cho Mobile hoặc script giả lập)
   * Endpoint: POST /api/auth/qr-login/confirm
   */
  async confirmQrLogin(payload: ConfirmQrPayload): Promise<{ success: boolean }> {
    const res = await api.post<ApiResponse<{ success: boolean }>>('/auth/qr-login/confirm', payload)
    return unwrap(res.data)
  },

  /**
   * 9. Xác thực mã PIN 6 số để nhận transactionToken dùng 1 lần trong 60 giây
   * Endpoint: POST /api/auth/pin/verify
   * paymentId và amount bắt buộc theo verifyPinSchema backend
   */
  async verifyPin(payload: VerifyPinPayload): Promise<VerifyPinResponse> {
    if (!payload.paymentId || !payload.amount) throw new Error('Thiếu thông tin giao dịch cần xác thực.')
    const res = await api.post<ApiResponse<VerifyPinResponse>>('/auth/pin/verify', {
      pin: payload.pin,
      paymentId: payload.paymentId,
      amount: String(payload.amount)
    })
    return unwrap(res.data)
  },

  /**
   * 10. Lấy trạng thái cài đặt & khóa của mã PIN
   * Endpoint: GET /api/auth/pin/status
   */
  async getPinStatus() {
    const res = await api.get<ApiResponse<PinStatusResponse>>('/auth/pin/status')
    const status = unwrap(res.data)
    const seconds = status.remainingLockSeconds
    const lockExpiresAt = status.isLocked && Number.isFinite(seconds) && seconds > 0
      ? Date.now() + seconds * 1000
      : null
    return { ...status, lockExpiresAt }
  },

  /**
   * 11. Thiết lập mã PIN lần đầu
   * Endpoint: POST /api/auth/pin/setup
   */
  async setupPin(payload: SetupPinPayload): Promise<{ success: boolean }> {
    const res = await api.post<ApiResponse<{ success: boolean }>>('/auth/pin/setup', payload)
    return unwrap(res.data)
  },

  /**
   * 12. Đổi mã PIN giao dịch
   * Endpoint: POST /api/auth/pin/change
   */
  async changePin(payload: ChangePinPayload): Promise<{ success: boolean }> {
    const res = await api.post<ApiResponse<{ success: boolean }>>('/auth/pin/change', payload)
    return unwrap(res.data)
  },

  /**
   * 12b. Quên mã PIN: gửi OTP 6 ký tự về email tài khoản
   * Endpoint: POST /api/auth/pin/forgot
   */
  async forgotPin(): Promise<{ message: string }> {
    const res = await api.post<ApiResponse<{ message: string }>>('/auth/pin/forgot')
    return unwrap(res.data)
  },

  /**
   * 12c. Đặt lại mã PIN bằng mã OTP email
   * Endpoint: POST /api/auth/pin/reset
   */
  async resetPin(payload: { otp: string; newPin: string; confirmNewPin: string }): Promise<{ message: string }> {
    const res = await api.post<ApiResponse<{ message: string }>>('/auth/pin/reset', payload)
    return unwrap(res.data)
  },

  /**
   * 13. Yêu cầu gửi mã xác nhận 6 ký tự về email để đặt lại mật khẩu
   * Endpoint: POST /api/auth/forgot-password
   */
  async forgotPassword(payload: ForgotPasswordPayload): Promise<ForgotPasswordResponse> {
    const res = await api.post<ApiResponse<ForgotPasswordResponse>>('/auth/forgot-password', {
      email: payload.email.trim().toLowerCase()
    })
    return unwrap(res.data)
  },

  /**
   * 14. Đặt lại mật khẩu bằng mã xác nhận 6 ký tự gửi qua email
   * Endpoint: POST /api/auth/reset-password
   */
  async resetPassword(payload: ResetPasswordPayload): Promise<{ reset: boolean }> {
    const res = await api.post<ApiResponse<{ reset: boolean }>>('/auth/reset-password', {
      email: payload.email.trim().toLowerCase(),
      code: payload.code.trim().toUpperCase(),
      newPassword: payload.newPassword,
      confirmNewPassword: payload.confirmNewPassword
    })
    return unwrap(res.data)
  },

  /**
   * 15. Đổi mật khẩu tài khoản bằng mã PIN giao dịch 6 chữ số
   * Endpoint: POST /api/auth/change-password
   */
  async changePassword(payload: ChangePasswordByPinPayload): Promise<{ changed: boolean }> {
    const res = await api.post<ApiResponse<{ changed: boolean }>>('/auth/change-password', payload)
    return unwrap(res.data)
  }
}

/**
 * Gộp authService cũ vào đây làm một điểm gọi duy nhất (Single Source of Truth)
 */
export const authService = {
  signUp: (username: string, password: string, email: string, firstName: string, lastName: string, phone: string) =>
    authApi.signUp({ username, password, email, firstName, lastName, phone }),
  signIn: (username: string, password: string) =>
    authApi.signIn({ username, password }),
  signOut: () => authApi.signOut(),
  refresh: () => authApi.refresh()
}

export default authApi
