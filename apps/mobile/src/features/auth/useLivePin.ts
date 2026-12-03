import { useEffect, useRef, useState } from 'react'
import { ApiError } from '@finvault/api-client'
import { api, mobileSessionStore } from '../../lib/api'
import { errorMessage } from '../../lib/errors'
import type { PinFlowError, PinStatus, TransactionPinAuthorization, TransactionPinProps } from './pin.types'

type PinFlow = { mode: 'manage' } | (TransactionPinProps & { mode: 'verify'; amount: string })

const setupSteps = ['Nhập mã PIN mới', 'Nhập lại mã PIN mới']
const changeSteps = ['Nhập mã PIN hiện tại', ...setupSteps]
const verifySteps = ['Nhập mã PIN giao dịch']

export function normalizePinAmount(amount: string): string | null {
  if (!/^\d+(?:\.0+)?$/.test(amount)) return null
  const integer = amount.split('.')[0].replace(/^0+/, '')
  return integer || null
}

function describePinError(error: unknown): PinFlowError {
  const code = error instanceof ApiError ? error.code : 'PIN_REQUEST_FAILED'
  const remaining = error instanceof ApiError ? error.details?.remainingAttempts : undefined
  switch (code) {
    case 'INVALID_PIN':
      return {
        code,
        message: typeof remaining === 'number' && Number.isInteger(remaining) && remaining > 0
          ? `Mã PIN không đúng. Bạn còn ${remaining} lần thử.`
          : 'Mã PIN không đúng.',
      }
    case 'INVALID_OLD_PIN': return { code, message: 'Mã PIN hiện tại không đúng.' }
    case 'PIN_LOCKED': return { code, message: 'Mã PIN đang bị khóa.' }
    case 'PIN_NOT_SETUP': return { code, message: 'Bạn cần tạo mã PIN giao dịch trong tab Tôi.' }
    case 'PIN_ALREADY_EXISTS': return { code, message: 'Tài khoản đã có mã PIN. Kiểm tra lại trạng thái để chuyển sang đổi PIN.' }
    case 'PIN_STATUS_INVALID': return { code, message: 'Không đọc được trạng thái PIN. Vui lòng kiểm tra lại.' }
    case 'SESSION_EXPIRED':
    case 'UNAUTHORIZED': return { code, message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' }
    default: return { code, message: errorMessage(error) }
  }
}

function lockDeadline(seconds: unknown): number | null {
  return typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0 ? Date.now() + seconds * 1000 : null
}

export function useLivePin(flow: PinFlow) {
  const [status, setStatus] = useState<PinStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)
  const [error, setError] = useState<PinFlowError | null>(null)
  const [lockedUntil, setLockedUntil] = useState<number | null>(null)
  const [secondsLeft, setSecondsLeft] = useState(0)
  const [step, setStep] = useState(0)
  const [padVersion, setPadVersion] = useState(0)
  const [busy, setBusy] = useState(false)
  const [complete, setComplete] = useState(false)
  const inputs = useRef<string[]>([])
  const inFlight = useRef<AbortController | null>(null)

  const isVerify = flow.mode === 'verify'
  const isChange = !isVerify && status?.hasPin
  const steps = isVerify ? verifySteps : isChange ? changeSteps : setupSteps

  useEffect(() => {
    const controller = new AbortController()
    void api.pin.status(controller.signal).then((result) => {
      if (controller.signal.aborted) return
      setStatus(result)
      setLockedUntil(result.isLocked ? lockDeadline(result.remainingLockSeconds) : null)
      setSecondsLeft(result.isLocked ? result.remainingLockSeconds : 0)
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setError(describePinError(failure))
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [reload])

  useEffect(() => () => {
    inputs.current = []
    inFlight.current?.abort()
  }, [])

  useEffect(() => {
    if (lockedUntil === null) return
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((lockedUntil - Date.now()) / 1000))
      setSecondsLeft(remaining)
      if (remaining === 0) clearInterval(timer)
    }, 1000)
    return () => clearInterval(timer)
  }, [lockedUntil])

  const clearInputs = () => {
    inputs.current = []
    setStep(0)
    setPadVersion((version) => version + 1)
  }

  const retryStatus = () => {
    clearInputs()
    setLoading(true)
    setError(null)
    setStatus(null)
    setReload((count) => count + 1)
  }

  const cancel = () => {
    inFlight.current?.abort()
    inFlight.current = null
    clearInputs()
    setBusy(false)
  }

  const submit = async (pin: string) => {
    if (!/^\d{6}$/.test(pin) || !status || status.isLocked || complete || inFlight.current) return
    if (flow.mode === 'verify' && !status.hasPin) return
    setError(null)

    if (isChange && step === 1 && pin === inputs.current[0]) {
      clearInputs()
      setError({ code: 'PIN_UNCHANGED', message: 'Mã PIN mới phải khác mã PIN hiện tại.' })
      return
    }
    if (step < steps.length - 1) {
      inputs.current[step] = pin
      setStep(step + 1)
      return
    }
    if (!isVerify && pin !== inputs.current[step - 1]) {
      clearInputs()
      setError({ code: 'PIN_MISMATCH', message: 'Mã PIN xác nhận không khớp. Vui lòng nhập lại.' })
      return
    }

    const owner = mobileSessionStore.getUserId()
    if (!owner) {
      clearInputs()
      setError({ code: 'SESSION_EXPIRED', message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' })
      return
    }
    const controller = new AbortController()
    const saved = inputs.current
    inFlight.current = controller
    setBusy(true)
    clearInputs()

    let authorization: TransactionPinAuthorization | undefined
    const isCurrent = () => !controller.signal.aborted && mobileSessionStore.getUserId() === owner
    try {
      if (flow.mode === 'verify') {
        const { paymentId } = flow.request
        const { amount } = flow
        const requestedAt = Date.now()
        const { transactionToken, expiresIn } = await api.pin.verify({ pin, paymentId, amount }, controller.signal)
        const expiresAt = requestedAt + Math.min(expiresIn, 60) * 1000
        if (typeof transactionToken !== 'string' || !transactionToken || !Number.isFinite(expiresIn) || expiresAt <= Date.now()) {
          throw new ApiError(502, 'PIN_RESPONSE_INVALID', 'Invalid or expired PIN response')
        }
        authorization = { paymentId, amount, transactionToken, expiresAt }
      } else if (isChange) {
        await api.pin.change({ oldPin: saved[0], newPin: saved[1], confirmNewPin: pin }, controller.signal)
      } else {
        await api.pin.setup({ pin: saved[0], confirmPin: pin }, controller.signal)
      }
      if (!isCurrent()) return
      setComplete(true)
    } catch (failure: unknown) {
      if (!isCurrent()) return
      const issue = describePinError(failure)
      setError(issue)
      if (issue.code === 'PIN_LOCKED') {
        const remaining = failure instanceof ApiError ? failure.details?.remainingSeconds : undefined
        setStatus({ ...status, isLocked: true })
        setLockedUntil(lockDeadline(remaining))
        setSecondsLeft(typeof remaining === 'number' && Number.isFinite(remaining) && remaining > 0 ? remaining : 0)
      }
      if (flow.mode === 'verify') flow.onError?.(issue)
      return
    } finally {
      saved.fill('')
      if (inFlight.current === controller) {
        inFlight.current = null
        if (!controller.signal.aborted) setBusy(false)
      }
    }
    if (authorization && flow.mode === 'verify' && isCurrent()) flow.onSuccess(authorization)
  }

  return { status, loading, error, secondsLeft, step, stepLabel: steps[step], stepCount: steps.length, finalStep: step === steps.length - 1,
    padVersion, busy, complete, isChange, retryStatus, cancel, submit }
}
