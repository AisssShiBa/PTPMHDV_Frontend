import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, type AppStateStatus } from 'react-native'
import { ApiError } from '@finvault/api-client'
import {
  createTopupIntent,
  extractTopupCorrelation,
  isAmbiguousTopupError,
  isTopupTerminal,
  validateTopupAmount,
  validateTopupRedirectUrl
} from './topup.schema'
import type {
  AppForegroundPort,
  ExternalBrowserPort,
  TopupApiPort,
  TopupPhase,
  TopupProvider,
  TopupRecord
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

export interface UseTopupFlowOptions {
  api: TopupApiPort
  browser?: ExternalBrowserPort
  foregroundPort?: AppForegroundPort
  approvedVnpayUrl?: string
  pollIntervalMs?: number
  onApproved?: (record: TopupRecord) => void
}

export function useTopupFlow({
  api,
  browser,
  foregroundPort,
  approvedVnpayUrl,
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
  onApproved
}: UseTopupFlowOptions) {
  const [phase, setPhase] = useState<TopupPhase>('IDLE')
  const [topupId, setTopupId] = useState<string | null>(null)
  const [record, setRecord] = useState<TopupRecord | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [isForeground, setIsForeground] = useState<boolean>(() =>
    foregroundPort ? foregroundPort.isForeground() : AppState.currentState === 'active'
  )

  const intentRef = useRef(createTopupIntent())
  const mountedRef = useRef(true)
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const activePollAbortRef = useRef<AbortController | null>(null)
  const topupIdRef = useRef<string | null>(null)

  const clearPollTimer = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current)
      pollTimerRef.current = null
    }
    activePollAbortRef.current?.abort()
    activePollAbortRef.current = null
  }, [])

  useEffect(() => {
    mountedRef.current = true
    const port = foregroundPort ?? createDefaultForegroundPort()
    const unsubscribe = port.subscribe((nextForeground) => {
      if (!mountedRef.current) return
      setIsForeground(nextForeground)
    })
    return () => {
      mountedRef.current = false
      unsubscribe()
      clearPollTimer()
    }
  }, [clearPollTimer, foregroundPort])

  const fetchTopupStatus = useCallback(async (id: string): Promise<TopupRecord | null> => {
    activePollAbortRef.current?.abort()
    const controller = new AbortController()
    activePollAbortRef.current = controller

    try {
      const latest = await api.getTopup(id, controller.signal)
      if (!mountedRef.current || controller.signal.aborted || topupIdRef.current !== id) {
        return null
      }
      setRecord(latest)
      setErrorMessage('')
      if (isTopupTerminal(latest.status)) {
        setPhase('TERMINAL')
        clearPollTimer()
        if (latest.status === 'APPROVED') {
          onApproved?.(latest)
        }
      } else {
        setPhase('POLLING')
      }
      return latest
    } catch (error) {
      if (!mountedRef.current || controller.signal.aborted) return null
      if (isAmbiguousTopupError(error)) {
        setPhase('UNKNOWN')
        setErrorMessage(
          error instanceof ApiError
            ? error.message
            : 'Chưa nhận được kết quả từ máy chủ. Vui lòng kiểm tra lại trạng thái.'
        )
      } else {
        setErrorMessage(
          error instanceof ApiError
            ? error.message
            : 'Không thể kiểm tra trạng thái đơn nạp tiền.'
        )
      }
      return null
    }
  }, [api, clearPollTimer, onApproved])

  const isRecordTerminal = Boolean(record && isTopupTerminal(record.status))

  // Poll only while app is in foreground and topupId is non-terminal.
  useEffect(() => {
    if (!topupId || !isForeground) {
      clearPollTimer()
      return
    }
    if (isRecordTerminal) {
      clearPollTimer()
      return
    }
    if (phase !== 'POLLING' && phase !== 'REDIRECTING') {
      return
    }

    let cancelled = false
    const run = async () => {
      const latest = await fetchTopupStatus(topupId)
      if (cancelled || !mountedRef.current) return
      if (latest && isTopupTerminal(latest.status)) return
      pollTimerRef.current = setTimeout(() => {
        void run()
      }, pollIntervalMs)
    }

    void run()
    return () => {
      cancelled = true
      clearPollTimer()
    }
  }, [clearPollTimer, fetchTopupStatus, isForeground, isRecordTerminal, phase, pollIntervalMs, topupId])

  const startTopup = useCallback(async (rawAmount: string, provider: TopupProvider = 'vnpay'): Promise<boolean> => {
    setErrorMessage('')
    const parsed = validateTopupAmount(rawAmount)
    if (!parsed.ok) {
      setErrorMessage(parsed.message)
      return false
    }
    const approvedUrl =
      approvedVnpayUrl ??
      process.env.EXPO_PUBLIC_VNPAY_PAYMENT_URL ??
      'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html'
    if (provider === 'vnpay' && !approvedUrl?.trim()) {
      setErrorMessage('Môi trường này chưa cấu hình cổng thanh toán VNPAY.')
      return false
    }

    let key: string
    try {
      key = intentRef.current.acquire(parsed.amount)
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Đang có giao dịch nạp tiền chờ xử lý.')
      return false
    }

    setPhase('CREATING')
    try {
      const created = await api.createTopup(parsed.amount, key, undefined, provider)
      if (!mountedRef.current) return false

      topupIdRef.current = created.topupId
      setTopupId(created.topupId)
      setRecord(null)
      setPhase('REDIRECTING')
      const safeUrl = validateTopupRedirectUrl(created.paymentUrl, approvedUrl)

      if (!browser) {
        setErrorMessage('Chưa cấu hình trình duyệt ngoài để mở cổng thanh toán (D07).')
        setPhase('POLLING')
        return true
      }

      await browser.openUrl(safeUrl.href)
      if (!mountedRef.current) return true
      setPhase('POLLING')
      return true
    } catch (error) {
      if (!mountedRef.current) return false
      if (topupIdRef.current || isAmbiguousTopupError(error)) {
        // Keep the same Idempotency-Key so retrying uses the exact same intent.
        setPhase('UNKNOWN')
      } else {
        setPhase('ERROR')
        intentRef.current.release()
        intentRef.current.reset()
      }
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'Không thể khởi tạo đơn nạp tiền. Vui lòng thử lại.'
      )
      return false
    } finally {
      intentRef.current.release()
    }
  }, [api, approvedVnpayUrl, browser])

  const handleReturnCallback = useCallback(async (callbackUrl: string): Promise<TopupRecord | null> => {
    const correlation = extractTopupCorrelation(callbackUrl)
    // Never credit from return URL parameters; correlate and GET from server.
    const targetId = correlation.topupId ?? topupIdRef.current
    if (targetId) {
      topupIdRef.current = targetId
      setTopupId(targetId)
      setPhase('POLLING')
      return fetchTopupStatus(targetId)
    }

    if (correlation.vnpTxnRef && api.listTopups) {
      try {
        const list = await api.listTopups()
        const matches = list.filter((row) => row.code === correlation.vnpTxnRef)
        if (matches.length === 1) {
          topupIdRef.current = matches[0].id
          setTopupId(matches[0].id)
          setPhase('POLLING')
          return fetchTopupStatus(matches[0].id)
        }
      } catch {
        // Fall through to ambiguous error message.
      }
    }

    if (mountedRef.current) {
      setPhase('UNKNOWN')
      setErrorMessage('Không xác định được mã đơn nạp tiền từ liên kết quay lại. Vui lòng kiểm tra lịch sử nạp.')
    }
    return null
  }, [api, fetchTopupStatus])

  const refreshStatus = useCallback(async () => {
    if (!topupIdRef.current) return null
    return fetchTopupStatus(topupIdRef.current)
  }, [fetchTopupStatus])

  const resetTopupFlow = useCallback(() => {
    clearPollTimer()
    intentRef.current.reset()
    topupIdRef.current = null
    setTopupId(null)
    setRecord(null)
    setErrorMessage('')
    setPhase('IDLE')
  }, [clearPollTimer])

  return {
    phase,
    topupId,
    record,
    errorMessage,
    isForeground,
    currentIdempotencyKey: () => intentRef.current.currentKey(),
    startTopup,
    handleReturnCallback,
    refreshStatus,
    resetTopupFlow
  }
}
