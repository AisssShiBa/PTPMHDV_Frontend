import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, type AppStateStatus } from 'react-native'
import { ApiError } from '@finvault/api-client'
import {
  buildCashOutPinVerifyPayload,
  createCashOutIntent,
  isCashOutInProgress,
  isCashOutTerminal,
  validateCashOutInput
} from './cashout.schema'
import { isAmbiguousTopupError } from './topup.schema'
import type {
  AppForegroundPort,
  CashOutApiPort,
  CashOutPhase,
  CashOutPinRequest,
  CashOutRecord
} from './types'

const DEFAULT_POLL_INTERVAL_MS = 3000

function createDefaultForegroundPort(): AppForegroundPort {
  return {
    isForeground: () => AppState.currentState === 'active',
    subscribe: (listener) => {
      const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
        listener(next === 'active')
      })
      return () => sub.remove()
    }
  }
}

export interface UseCashOutFlowOptions {
  api: CashOutApiPort
  authUserId?: string
  foregroundPort?: AppForegroundPort
  pollIntervalMs?: number
  onRequestPin?: (request: CashOutPinRequest) => Promise<string | null>
  onSettled?: (order: CashOutRecord) => void
}

export function useCashOutFlow({
  api,
  authUserId,
  foregroundPort,
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
  onRequestPin,
  onSettled
}: UseCashOutFlowOptions) {
  const [phase, setPhase] = useState<CashOutPhase>('IDLE')
  const [order, setOrder] = useState<CashOutRecord | null>(null)
  const [canConfirm, setCanConfirm] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [isForeground, setIsForeground] = useState<boolean>(() =>
    foregroundPort ? foregroundPort.isForeground() : AppState.currentState === 'active'
  )

  const intentRef = useRef(createCashOutIntent())
  const mountedRef = useRef(true)
  const confirmingRef = useRef(false)
  const confirmationSentRef = useRef(false)
  const activeOrderIdRef = useRef<string | null>(null)
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pollAbortRef = useRef<AbortController | null>(null)

  const clearPoll = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current)
      pollTimerRef.current = null
    }
    pollAbortRef.current?.abort()
    pollAbortRef.current = null
  }, [])

  useEffect(() => {
    mountedRef.current = true
    const port = foregroundPort ?? createDefaultForegroundPort()
    const unsubscribe = port.subscribe((fg) => {
      if (mountedRef.current) setIsForeground(fg)
    })
    return () => {
      mountedRef.current = false
      unsubscribe()
      clearPoll()
    }
  }, [clearPoll, foregroundPort])

  const applyServerOrder = useCallback((nextOrder: CashOutRecord, nextPhase?: CashOutPhase) => {
    if (authUserId && nextOrder.userId !== authUserId) {
      throw new ApiError(403, 'FORBIDDEN', 'Phản hồi lệnh rút tiền không thuộc tài khoản hiện tại.')
    }
    activeOrderIdRef.current = nextOrder.id
    setOrder(nextOrder)
    setCanConfirm(nextOrder.status === 'REQUESTED' && !confirmationSentRef.current)

    if (isCashOutTerminal(nextOrder.status)) {
      setPhase('TERMINAL')
      clearPoll()
      onSettled?.(nextOrder)
      return nextOrder
    }

    if (nextPhase) {
      setPhase(nextPhase)
    } else if (nextOrder.status === 'REQUESTED') {
      setPhase('READY_TO_CONFIRM')
    } else {
      setPhase('POLLING')
    }
    return nextOrder
  }, [authUserId, clearPoll, onSettled])

  const reconcile = useCallback(async (targetId?: string): Promise<CashOutRecord | null> => {
    const id = targetId ?? activeOrderIdRef.current
    if (!id || confirmingRef.current) return null

    // Recovered orders from outside this session stay read-only to prevent replay.
    if (targetId && targetId !== activeOrderIdRef.current) {
      confirmationSentRef.current = true
    }

    pollAbortRef.current?.abort()
    const controller = new AbortController()
    pollAbortRef.current = controller

    try {
      const latest = await api.getCashOut(id, controller.signal)
      if (!mountedRef.current || controller.signal.aborted) return null
      setErrorMessage('')
      return applyServerOrder(latest)
    } catch (error) {
      if (!mountedRef.current || controller.signal.aborted) return null
      setPhase('UNKNOWN')
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'Không thể kiểm tra trạng thái lệnh rút tiền. Vui lòng thử lại.'
      )
      return null
    }
  }, [api, applyServerOrder])

  // Poll only while app is in foreground and order is HOLDING or PAYOUT_PENDING.
  useEffect(() => {
    if (!order || !isForeground || !isCashOutInProgress(order.status)) {
      clearPoll()
      return
    }
    if (phase !== 'POLLING' && phase !== 'UNKNOWN') return

    let cancelled = false
    const tick = async () => {
      const latest = await reconcile(order.id)
      if (cancelled || !mountedRef.current) return
      if (latest && isCashOutTerminal(latest.status)) return
      pollTimerRef.current = setTimeout(() => {
        void tick()
      }, pollIntervalMs)
    }

    pollTimerRef.current = setTimeout(() => {
      void tick()
    }, pollIntervalMs)

    return () => {
      cancelled = true
      clearPoll()
    }
  }, [clearPoll, isForeground, order, phase, pollIntervalMs, reconcile])

  const create = useCallback(async (input: { amount: string; destination?: string }): Promise<CashOutRecord | null> => {
    setErrorMessage('')
    const validation = validateCashOutInput(input)
    if (!validation.ok) {
      setErrorMessage(validation.message)
      return null
    }
    if (order) {
      setErrorMessage('Đã có lệnh rút tiền đang theo dõi. Vui lòng kiểm tra trạng thái hoặc tạo lệnh mới sau khi kết thúc.')
      return null
    }

    let key: string
    try {
      key = intentRef.current.acquire(validation.payload)
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : 'Đang xử lý yêu cầu rút tiền.')
      return null
    }

    setPhase('CREATING')
    try {
      const created = await api.createCashOut(validation.payload, key)
      if (!mountedRef.current) return null
      confirmationSentRef.current = false
      return applyServerOrder(created, 'READY_TO_CONFIRM')
    } catch (error) {
      if (!mountedRef.current) return null
      if (isAmbiguousTopupError(error)) {
        // Keep the same Idempotency-Key so retrying create does not duplicate the order.
        setPhase('UNKNOWN')
      } else {
        setPhase('ERROR')
        intentRef.current.release()
        intentRef.current.reset()
      }
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'Không thể tạo lệnh rút tiền. Vui lòng thử lại.'
      )
      return null
    } finally {
      intentRef.current.release()
    }
  }, [api, applyServerOrder, order])

  const confirmWithToken = useCallback(async (transactionToken: string): Promise<CashOutRecord | null> => {
    if (!order || confirmingRef.current || confirmationSentRef.current || order.status !== 'REQUESTED') {
      return null
    }

    confirmingRef.current = true
    confirmationSentRef.current = true
    setCanConfirm(false)
    setErrorMessage('')
    setPhase('CONFIRMING')

    try {
      const settled = await api.confirmCashOut(order.id, transactionToken)
      if (!mountedRef.current) return null
      return applyServerOrder(settled)
    } catch (error) {
      if (!mountedRef.current) return null
      const code = error instanceof ApiError ? error.code : ''
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'Chưa xác định được kết quả xác nhận rút tiền. Đang đối soát với máy chủ.'
      )
      // Immediately query server GET status; never replay the used token or auto-release.
      try {
        const latest = await api.getCashOut(order.id)
        if (!mountedRef.current) return null
        if (code === 'TRANSACTION_TOKEN_EXPIRED' && latest.status === 'REQUESTED') {
          confirmationSentRef.current = false
        }
        return applyServerOrder(latest, isCashOutTerminal(latest.status) ? 'TERMINAL' : 'POLLING')
      } catch {
        if (mountedRef.current) setPhase('UNKNOWN')
        return null
      }
    } finally {
      confirmingRef.current = false
    }
  }, [api, applyServerOrder, order])

  const confirmWithSharedPin = useCallback(async (directPin?: string): Promise<CashOutRecord | null> => {
    if (!order || confirmingRef.current || confirmationSentRef.current || order.status !== 'REQUESTED') {
      return null
    }
    setErrorMessage('')

    let token: string | null = null
    try {
      if (onRequestPin) {
        token = await onRequestPin({
          paymentId: order.id,
          amount: order.amount.replace(/\.0+$/, '')
        })
      } else {
        const trimmedPin = directPin?.trim() ?? ''
        if (!/^\d{6}$/.test(trimmedPin)) {
          setErrorMessage('Mã PIN phải gồm đúng 6 chữ số.')
          return null
        }
        if (!api.verifyPin) {
          setErrorMessage('Luồng xác thực PIN chung chưa được kết nối.')
          return null
        }
        const pinRes = await api.verifyPin(buildCashOutPinVerifyPayload(order, trimmedPin))
        token = pinRes.transactionToken
      }
    } catch (error) {
      if (mountedRef.current) {
        setErrorMessage(error instanceof ApiError ? error.message : 'Xác thực mã PIN thất bại.')
      }
      return null
    }

    if (!token) {
      // User canceled PIN modal; closing modal never cancels the cashout order.
      return null
    }
    return confirmWithToken(token)
  }, [api, confirmWithToken, onRequestPin, order])

  const resetCashOutFlow = useCallback(() => {
    if (confirmingRef.current) return
    clearPoll()
    intentRef.current.reset()
    confirmationSentRef.current = false
    activeOrderIdRef.current = null
    setOrder(null)
    setCanConfirm(false)
    setErrorMessage('')
    setPhase('IDLE')
  }, [clearPoll])

  return {
    phase,
    order,
    canConfirm,
    errorMessage,
    isForeground,
    currentIdempotencyKey: () => intentRef.current.currentKey(),
    create,
    confirmWithSharedPin,
    confirmWithToken,
    reconcile,
    resetCashOutFlow
  }
}
