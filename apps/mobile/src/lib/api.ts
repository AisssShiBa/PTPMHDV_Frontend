import { createApiClient } from '@finvault/api-client'
import * as SecureStore from 'expo-secure-store'
import { createMobileSessionStore } from './sessionStore'

const useMock = process.env.EXPO_PUBLIC_USE_MOCK === 'true'
const baseURL = process.env.EXPO_PUBLIC_API_BASE_URL ||
  `http://10.0.2.2:${useMock ? '4010' : '3000'}/api`
export { baseURL }

export const mobileSessionStore = createMobileSessionStore(SecureStore)
const sessionExpiredListeners = new Set<() => void>()

export function subscribeSessionExpired(listener: () => void): () => void {
  sessionExpiredListeners.add(listener)
  return () => { sessionExpiredListeners.delete(listener) }
}

// All mobile features use this instance and the existing shared API client.
export const api = createApiClient({
  baseURL,
  platform: 'mobile',
  tokenStore: mobileSessionStore,
  onSessionExpired: () => {
    for (const listener of sessionExpiredListeners) listener()
  },
})
