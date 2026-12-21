import type { SessionData } from '@finvault/api-client'

export type MobileSession = Omit<SessionData, 'user'> & {
  user: SessionData['user'] & {
    username?: string
    email?: string
    phone?: string | null
    firstName?: string
    lastName?: string
    role?: string
  }
}

export type SignInPayload = { username: string; password: string }
