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

export type SignUpResponse = {
  pendingVerification?: boolean
  email?: string
  expiresInSeconds?: number
}

export const authApi = {
  async signIn(payload: SignInPayload): Promise<MobileSession> {
    return persistSession(await api.auth.signIn<MobileSession>(payload))
  },
  async signUp(payload: RegistrationPayload): Promise<SignUpResponse> {
    const res = await api.auth.signUp<SignUpResponse>(payload)
    return res ?? {}
  },
  async verifySignUpEmail(payload: { email: string; code: string }): Promise<void> {
    await api.auth.verifySignUpEmail(payload)
  },
  async forgotPassword(email: string): Promise<{ sent: boolean; expiresInSeconds: number }> {
    return api.auth.forgotPassword({ email })
  },
  async resetPassword(payload: {
    email: string
    code: string
    newPassword: string
    confirmNewPassword: string
  }): Promise<{ reset: boolean }> {
    return api.auth.resetPassword(payload)
  },
  async changePassword(payload: {
    pin: string
    newPassword: string
    confirmNewPassword: string
  }): Promise<{ changed: boolean }> {
    return api.auth.changePassword(payload)
  },
  async forgotPin(): Promise<{ message: string }> {
    return api.pin.forgot()
  },
  async resetPin(payload: {
    otp: string
    newPin: string
    confirmNewPin: string
  }): Promise<{ message: string }> {
    return api.pin.reset(payload)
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
