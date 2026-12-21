import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '@finvault/api-client'
import { subscribeSessionExpired } from '../../../lib/api'
import { errorMessage as describeError } from '../../../lib/errors'
import { authApi } from '../auth.api'
import type { MobileSession } from '../types'

// Mount once at the app root; feature API calls share its token store automatically.
export function useAuthSession() {
  const [session, setSession] = useState<MobileSession | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [retryRestore, setRetryRestore] = useState(false)
  const activeRef = useRef(true)
  const pendingRef = useRef(false)
  const signOutRef = useRef(false)

  const acceptRestoration = useCallback((restored: MobileSession | null) => {
    if (!activeRef.current) return
    setSession(restored)
    setLoading(false)
  }, [])

  const rejectRestoration = useCallback((error: unknown) => {
    if (!activeRef.current) return
    setSession(null)
    setErrorMessage(describeError(error))
    setRetryRestore(!(error instanceof ApiError && error.code === 'SESSION_EXPIRED'))
    setLoading(false)
  }, [])

  useEffect(() => {
    activeRef.current = true
    const unsubscribe = subscribeSessionExpired(() => {
      setSession(null)
      setErrorMessage('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')
      setRetryRestore(false)
    })
    void authApi.restoreSession().then(acceptRestoration, rejectRestoration)
    return () => {
      activeRef.current = false
      unsubscribe()
    }
  }, [acceptRestoration, rejectRestoration])

  const signIn = async (username: string, password: string): Promise<boolean> => {
    if (pendingRef.current || loading || !username.trim() || !password) return false
    pendingRef.current = true
    setSubmitting(true)
    setErrorMessage('')
    setRetryRestore(false)
    try {
      const signedIn = await authApi.signIn({ username: username.trim(), password })
      if (activeRef.current) setSession(signedIn)
      return true
    } catch (error) {
      if (activeRef.current) setErrorMessage(describeError(error))
      return false
    } finally {
      pendingRef.current = false
      if (activeRef.current) setSubmitting(false)
    }
  }

  const signOut = async () => {
    if (signOutRef.current) return
    signOutRef.current = true
    setSigningOut(true)
    setErrorMessage('')
    try {
      await authApi.signOut()
    } catch (error) {
      if (activeRef.current) setErrorMessage(describeError(error))
    } finally {
      signOutRef.current = false
      if (activeRef.current) {
        setSession(null)
        setSigningOut(false)
      }
    }
  }

  return {
    session, loading, submitting, signingOut, errorMessage, retryRestore,
    signIn, signOut,
    signUp: authApi.signUp,
    retrySession: () => {
      setLoading(true)
      setErrorMessage('')
      setRetryRestore(false)
      void authApi.restoreSession().then(acceptRestoration, rejectRestoration)
    },
    clearError: () => setErrorMessage(''),
  }
}
