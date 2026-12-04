import type { QrLoginConfirmation } from '@finvault/api-client'
import { api, mobileSessionStore } from '../../lib/api'
import type { RegistrationPayload } from './registration'
import type { MobileSession, SignInPayload } from './types'

async function persistSession(session: MobileSession): Promise<MobileSession> {
  try {
    await mobileSessionStore.waitForPersistence()
    return session
  } catch (error) {
    mobileSessionStore.clear()
    await mobileSessionStore.waitForPersistence()
    throw error
  }
}

let restoration: Promise<MobileSession | null> | null = null

// Call only after the signed-in user chooses to approve the scanned Web QR.
export function confirmWebQrLogin(payload: QrLoginConfirmation, signal?: AbortSignal): Promise<void> {
  return api.auth.confirmQrLogin(payload, signal)
}

export const authApi = {
  async signIn(payload: SignInPayload): Promise<MobileSession> {
    return persistSession(await api.auth.signIn<MobileSession>(payload))
  },
  async signUp(payload: RegistrationPayload): Promise<void> {
    await api.auth.signUp(payload)
  },
  async signOut(): Promise<void> {
    try {
      await api.auth.signOut()
    } finally {
      await mobileSessionStore.waitForPersistence()
    }
  },
  restoreSession(): Promise<MobileSession | null> {
    if (!restoration) {
      restoration = (async () => {
        await mobileSessionStore.waitForPersistence()
        const stored = await mobileSessionStore.restoreRefreshToken()
        if (!stored) return null
        try {
          return await persistSession(await api.auth.refresh<MobileSession>())
        } catch (error) {
          // Refresh failures can clear the store inside the shared API client.
          await mobileSessionStore.waitForPersistence()
          throw error
        }
      })().finally(() => { restoration = null })
    }
    return restoration
  },
}
