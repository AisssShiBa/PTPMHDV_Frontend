import axios, { type InternalAxiosRequestConfig } from 'axios'
import { useAuthStore } from '@/features/auth/stores/useAuthStore'

declare module 'axios' {
  interface AxiosRequestConfig { fundingNoReplay?: boolean }
}

export interface SessionRequest extends InternalAxiosRequestConfig {
  _retried?: boolean
  _owner?: string
}

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:3000/api' : '/api')
const skipNgrokWarning = apiBaseUrl.includes('ngrok') || import.meta.env.VITE_NGROK_SKIP_WARNING === 'true'

export const api = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  timeout: 20000,
  headers: skipNgrokWarning ? { 'ngrok-skip-browser-warning': 'true' } : undefined
})

api.interceptors.request.use((req: SessionRequest) => {
  const { accessToken, user } = useAuthStore.getState()
  if (accessToken) {
    req.headers.set('Authorization', 'Bearer ' + accessToken)
  } else {
    req.headers.delete('Authorization')
  }
  req._owner = user?.id
  return req
})

api.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError(error)) return Promise.reject(error)

    const original = error.config as SessionRequest | undefined
    if (
      !original ||
      original.fundingNoReplay ||
      original.signal?.aborted ||
      (original.url?.startsWith('/auth/') && !original.url.startsWith('/auth/pin/') && original.url !== '/auth/change-password') ||
      error.response?.status !== 401 ||
      original._retried
    ) {
      return Promise.reject(error)
    }

    const before = useAuthStore.getState()
    // Không replay request của tài khoản cũ bằng token tài khoản mới (so _owner)
    if (!original._owner || original._owner !== before.user?.id) {
      return Promise.reject(error)
    }

    original._retried = true
    const sentToken = original.headers.get('Authorization')

    // Nhiều request 401 dùng chung một promise refresh
    if (sentToken === 'Bearer ' + before.accessToken) {
      const refreshed = await before.refresh()
      if (!refreshed) {
        return Promise.reject(error)
      }
    }

    const after = useAuthStore.getState()
    if (!after.accessToken || original._owner !== after.user?.id || original.signal?.aborted) {
      return Promise.reject(error)
    }

    return api(original)
  }
)

export default api
