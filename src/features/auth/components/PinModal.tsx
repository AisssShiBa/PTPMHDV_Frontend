import { useState, useRef, useEffect } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ShieldCheck, Lock, AlertTriangle, Eye, EyeOff, Delete, QrCode, Smartphone, Loader2 } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { formatVndExact } from '@/lib/format'
import { errorCode, errorDetails, errorMessage } from '@/lib/apiResponse'
import { paymentApi } from '@/features/payment/api/payment.api'
import { authApi } from '../api/auth.api'
import { setupPinSchema } from '../schemas/auth.schema'
import { useAuthStore } from '../stores/useAuthStore'

type PinLock = number | 'unknown' | null

function PinKeypad({
  onKey,
  disabled
}: {
  onKey: (key: string) => void
  disabled: boolean
}) {
  return (
    <div className="pt-1">
      <div className="grid grid-cols-3 gap-1.5 max-w-[260px] mx-auto">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
          <button
            key={num}
            type="button"
            onClick={() => onKey(num)}
            disabled={disabled}
            className="h-9 rounded-xl bg-muted/60 hover:bg-muted font-bold text-sm text-foreground transition-all duration-100 active:scale-95 flex items-center justify-center shadow-xs cursor-pointer disabled:opacity-50"
          >
            {num}
          </button>
        ))}
        <div />
        <button
          type="button"
          onClick={() => onKey('0')}
          disabled={disabled}
          className="h-9 rounded-xl bg-muted/60 hover:bg-muted font-bold text-sm text-foreground transition-all duration-100 active:scale-95 flex items-center justify-center shadow-xs cursor-pointer disabled:opacity-50"
        >
          0
        </button>
        <button
          type="button"
          onClick={() => onKey('del')}
          disabled={disabled}
          aria-label="Xóa ký tự vừa nhập"
          className="h-9 rounded-xl bg-muted/40 hover:bg-muted/80 text-muted-foreground hover:text-foreground transition-all duration-100 active:scale-95 flex items-center justify-center shadow-xs cursor-pointer disabled:opacity-50"
        >
          <Delete className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

function pinFailureDetails(error: unknown) {
  const details = errorDetails<unknown>(error)
  const record = details && typeof details === 'object' ? details : {}
  const anyErr = error && typeof error === 'object' ? (error as Record<string, unknown>) : undefined
  const resData = (anyErr?.response as { data?: { error?: { code?: string; details?: Record<string, unknown>; lockedUntil?: string } } } | undefined)?.data
  const errDetails = (resData?.error?.details || record) as Record<string, unknown> | undefined
  const remaining = errDetails?.remainingAttempts ?? errDetails?.attemptsRemaining
  const remainingAttempts = typeof remaining === 'number' && Number.isInteger(remaining) && remaining >= 0
    ? remaining : undefined
  const lockTime = resData?.error?.lockedUntil || (record && 'lockedUntil' in record && typeof record.lockedUntil === 'string' ? record.lockedUntil : undefined)
  const timestamp = typeof lockTime === 'string' ? Date.parse(lockTime) : NaN
  const seconds = 'remainingSeconds' in (errDetails || {}) ? (errDetails as { remainingSeconds?: number }).remainingSeconds : undefined
  const deadline: PinLock = Number.isFinite(timestamp) ? timestamp
    : typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0
      ? Date.now() + seconds * 1000 : 'unknown'
  return { remainingAttempts, deadline }
}

export interface PinModalProps {
  open: boolean
  onOpenChange?: (open: boolean) => void
  title?: string
  description?: string
  paymentId: string
  amount: string
  onSuccess: (transactionToken: string) => void
  onCancel?: () => void
  qrApproval?: {
    label: string
    onRemoteSettled: (status: string) => void
  }
}

export function PinModal(props: PinModalProps) {
  const owner = useAuthStore((state) => state.user?.id)
  const [lock, setLock] = useState<{ owner: string | undefined; deadline: PinLock }>({ owner, deadline: null })
  return props.open ? <PinModalSession key={[owner, props.paymentId, props.amount].join(':')}
    {...props} initialLock={lock.owner === owner ? lock.deadline : null}
    onLock={(deadline) => setLock({ owner, deadline })} /> : null
}

function PinModalSession({
  open,
  onOpenChange,
  title = 'Xác thực mã PIN giao dịch',
  description = 'Vui lòng nhập mã PIN bảo mật 6 số để tiếp tục giao dịch.',
  paymentId,
  amount,
  onSuccess,
  onCancel,
  qrApproval,
  initialLock,
  onLock
}: PinModalProps & { initialLock: PinLock; onLock: (deadline: PinLock) => void }) {
  const [pin, setPin] = useState<string[]>(Array(6).fill(''))
  const [showPin, setShowPin] = useState(false)
  const [mode, setMode] = useState<'verify' | 'setup' | 'qr' | 'forgot'>('verify')
  const [hasPin, setHasPin] = useState<boolean | null>(null)
  const [forgotOtp, setForgotOtp] = useState('')
  const [forgotNewPin, setForgotNewPin] = useState('')
  const [forgotConfirmPin, setForgotConfirmPin] = useState('')
  const [forgotNotice, setForgotNotice] = useState<string | null>(null)
  const [remoteStatus, setRemoteStatus] = useState<string | null>(null)
  const qrApprovalRef = useRef(qrApproval)
  useEffect(() => {
    qrApprovalRef.current = qrApproval
  }, [qrApproval])
  const [setupPin, setSetupPin] = useState('')
  const [setupConfirmPin, setSetupConfirmPin] = useState('')
  const [activeSetupField, setActiveSetupField] = useState<'pin' | 'confirm'>('pin')
  const [showSetupPin, setShowSetupPin] = useState(false)
  const setupPinRef = useRef<HTMLInputElement | null>(null)
  const setupConfirmRef = useRef<HTMLInputElement | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [lockedUntil, setLockedUntil] = useState<PinLock>(initialLock)
  const [now, setNow] = useState(() => Date.now())
  const inputRefs = useRef<(HTMLInputElement | null)[]>([])
  const active = useRef(true)
  const verifying = useRef(false)
  const readingLock = useRef(false)
  const lockCountdown = typeof lockedUntil === 'number' ? Math.max(0, Math.ceil((lockedUntil - now) / 1000)) : 0
  const isLocked = lockedUntil === 'unknown' || lockCountdown > 0
  const hasBoundOrder = typeof paymentId === 'string' && paymentId.trim().length > 0
    && typeof amount === 'string' && /^[1-9]\d{0,17}(\.0+)?$/.test(amount)
  const canUseQr = Boolean(qrApproval && hasBoundOrder && !isLocked)
  const normalizedQrAmount = typeof amount === 'string' ? amount.replace(/\.0+$/, '') : ''
  const qrPayload = canUseQr && qrApproval
    ? JSON.stringify({
        kind: 'PAYMENT_APPROVAL',
        paymentId,
        amount: normalizedQrAmount,
        title: qrApproval.label
      })
    : ''

  useEffect(() => {
    let cancelled = false
    authApi.getPinStatus()
      .then((status) => {
        if (cancelled || !active.current) return
        setHasPin(Boolean(status.hasPin))
        const deadline: PinLock = status.isLocked ? status.lockExpiresAt ?? 'unknown' : null
        if (deadline !== null) {
          setNow(Date.now())
          setLockedUntil(deadline)
          onLock(deadline)
        }
      })
      .catch(() => {
        // Fallback silently if status endpoint is temporarily unavailable
      })
    return () => {
      cancelled = true
    }
  }, [onLock])

  useEffect(() => {
    if (!open || mode !== 'qr' || !canUseQr) return
    let stopped = false
    const controller = new AbortController()
    const poll = async () => {
      if (stopped || !active.current) return
      try {
        const record = await paymentApi.getPaymentById(paymentId, controller.signal)
        if (stopped || !active.current) return
        setRemoteStatus(record.status)
        if (['SUCCESS', 'FAILED', 'CANCELLED', 'EXPIRED', 'REFUNDED'].includes(record.status)) {
          stopped = true
          active.current = false
          qrApprovalRef.current?.onRemoteSettled(record.status)
          onOpenChange?.(false)
        }
      } catch {
        // Ignore transient polling errors while waiting for mobile confirmation.
      }
    }
    const timer = setInterval(() => void poll(), 2000)
    const initialTimer = setTimeout(() => void poll(), 1200)
    return () => {
      stopped = true
      clearInterval(timer)
      clearTimeout(initialTimer)
      controller.abort()
    }
  }, [open, mode, canUseQr, paymentId, onOpenChange])
  useEffect(() => { active.current = true; return () => { active.current = false } }, [])
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  // Xử lý khi gõ ký tự vào từng ô
  const handleDigitChange = (index: number, value: string) => {
    if (isLocked || isLoading) return

    // Chỉ nhận ký tự số từ 0 đến 9
    const cleanValue = value.replace(/\D/g, '')
    if (!cleanValue) {
      const newPin = [...pin]
      newPin[index] = ''
      setPin(newPin)
      return
    }

    const lastDigit = cleanValue.slice(-1)
    const newPin = [...pin]
    newPin[index] = lastDigit
    setPin(newPin)
    setErrorMsg(null)

    // Tự động nhảy focus sang ô tiếp theo
    if (index < 5 && lastDigit) {
      inputRefs.current[index + 1]?.focus()
    }

    // Nếu đã nhập đủ 6 số -> Tự động xác thực
    const fullPin = newPin.join('')
    if (fullPin.length === 6 && !newPin.includes('')) {
      verifyPin(fullPin)
    }
  }

  // Xử lý phím Backspace điều hướng lùi
  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !pin[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }

  // Xử lý dán (Paste) mã 6 số từ clipboard
  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault()
    if (isLocked || isLoading) return

    const pasteData = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (!pasteData) return

    const newPin = Array(6).fill('')
    for (let i = 0; i < pasteData.length; i++) {
      newPin[i] = pasteData[i]
    }
    setPin(newPin)

    if (pasteData.length === 6) {
      verifyPin(pasteData)
    } else {
      inputRefs.current[pasteData.length]?.focus()
    }
  }

  // Xử lý bàn phím số ảo on-screen
  const handleVirtualKey = (key: string) => {
    if (isLocked || isLoading) return

    if (key === 'del') {
      const lastFilledIndex = pin.findLastIndex((d) => d !== '')
      if (lastFilledIndex >= 0) {
        const newPin = [...pin]
        newPin[lastFilledIndex] = ''
        setPin(newPin)
        inputRefs.current[lastFilledIndex]?.focus()
      }
      return
    }

    const firstEmptyIndex = pin.findIndex((d) => d === '')
    if (firstEmptyIndex !== -1) {
      handleDigitChange(firstEmptyIndex, key)
    }
  }

  const handleSetupVirtualKey = (key: string) => {
    if (isLocked || isLoading) return
    setErrorMsg(null)

    if (key === 'del') {
      if (activeSetupField === 'confirm') {
        if (setupConfirmPin.length > 0) {
          setSetupConfirmPin((prev) => prev.slice(0, -1))
          return
        }
        setActiveSetupField('pin')
        setupPinRef.current?.focus()
        setSetupPin((prev) => prev.slice(0, -1))
        return
      }
      setSetupPin((prev) => prev.slice(0, -1))
      return
    }

    if (activeSetupField === 'pin') {
      if (setupPin.length < 6) {
        const next = `${setupPin}${key}`
        setSetupPin(next)
        if (next.length === 6) {
          setActiveSetupField('confirm')
          setupConfirmRef.current?.focus()
        }
        return
      }
      if (setupConfirmPin.length < 6) {
        setActiveSetupField('confirm')
        setupConfirmRef.current?.focus()
        setSetupConfirmPin((prev) => `${prev}${key}`)
      }
      return
    }

    if (setupConfirmPin.length < 6) {
      setSetupConfirmPin((prev) => `${prev}${key}`)
    }
  }

  const refreshLock = async () => {
    if (!active.current || readingLock.current) return
    const owner = useAuthStore.getState().user?.id
    readingLock.current = true
    setIsLoading(true)
    try {
      const status = await authApi.getPinStatus()
      if (!active.current || useAuthStore.getState().user?.id !== owner) return
      setHasPin(Boolean(status.hasPin))
      const deadline: PinLock = status.isLocked ? status.lockExpiresAt ?? 'unknown' : null
      setNow(Date.now)
      setLockedUntil(deadline)
      onLock(deadline)
      if (deadline === null) setErrorMsg(null)
    } catch (error: unknown) {
      if (active.current && useAuthStore.getState().user?.id === owner) {
        setErrorMsg(errorMessage(axios.isAxiosError(error) ? error : undefined))
      }
    } finally {
      readingLock.current = false
      if (active.current) setIsLoading(false)
    }
  }

  // Verify only the exact server-created order; never manufacture a token or binding.
  const verifyPin = async (inputPin: string) => {
    if (!active.current || verifying.current || isLocked) return
    if (!hasBoundOrder) {
      setErrorMsg('Giao dịch chưa sẵn sàng để xác thực mã PIN.')
      setPin(Array(6).fill(''))
      return
    }

    verifying.current = true
    setIsLoading(true)
    setErrorMsg(null)
    const owner = useAuthStore.getState().user?.id
    const isCurrentSession = () => active.current && useAuthStore.getState().user?.id === owner
    try {
      const res = await authApi.verifyPin({
        pin: inputPin,
        paymentId,
        amount
      })
      if (!active.current) return
      setPin(Array(6).fill(''))

      // Deliver the server's single-use, 60-second token only to its active session.
      if (!isCurrentSession()) return
      setPin(Array(6).fill(''))
      active.current = false
      onSuccess(res.transactionToken)
      onOpenChange?.(false)
    } catch (err: unknown) {
      if (!isCurrentSession()) return
      const code = errorCode(err)
      const { remainingAttempts, deadline } = pinFailureDetails(err)
      if (code === 'PIN_LOCKED') {
        setNow(Date.now)
        setLockedUntil(deadline)
        onLock(deadline)
        setErrorMsg('Tài khoản bị tạm khóa giao dịch do nhập sai mã PIN quá 5 lần.')
        if (deadline === 'unknown') {
          await refreshLock()
        }
      } else if (code === 'INVALID_PIN' && remainingAttempts !== undefined) {
        setErrorMsg(`Mã PIN không chính xác. Bạn còn ${remainingAttempts} lần thử.`)
      } else if (code === 'PIN_NOT_SETUP') {
        setMode('setup')
        setActiveSetupField('pin')
        setErrorMsg('Tài khoản chưa có mã PIN giao dịch. Vui lòng thiết lập mã PIN 6 số để tiếp tục.')
      } else {
        setErrorMsg(errorMessage(err))
      }

      if (!isCurrentSession()) return
      setPin(Array(6).fill(''))
      inputRefs.current[0]?.focus()
    } finally {
      verifying.current = false
      if (active.current) setIsLoading(false)
    }
  }

  const handleSetupPin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!active.current || verifying.current || isLoading) return
    const parsed = setupPinSchema.safeParse({ pin: setupPin, confirmPin: setupConfirmPin })
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Mã PIN thiết lập chưa hợp lệ.')
      return
    }
    const owner = useAuthStore.getState().user?.id
    verifying.current = true
    setIsLoading(true)
    setErrorMsg(null)
    try {
      await authApi.setupPin(parsed.data)
      if (!active.current || useAuthStore.getState().user?.id !== owner) return
      toast.success('Đã thiết lập mã PIN giao dịch thành công')
      setSetupPin('')
      setSetupConfirmPin('')
      setMode('verify')
      setPin(Array(6).fill(''))
      window.setTimeout(() => inputRefs.current[0]?.focus(), 0)
    } catch (err) {
      if (active.current && useAuthStore.getState().user?.id === owner) {
        setErrorMsg(errorMessage(err))
      }
    } finally {
      verifying.current = false
      if (active.current) setIsLoading(false)
    }
  }

  // Format đếm ngược phút:giây
  const formatCountdown = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }

  const handleClose = () => {
    active.current = false
    onCancel?.()
    onOpenChange?.(false)
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className="max-w-lg w-[calc(100vw-2rem)] max-h-[92vh] overflow-y-auto p-4 sm:p-5 space-y-2.5 rounded-3xl sm:rounded-3xl border-border bg-card shadow-2xl"
      >
        <DialogHeader className="text-center space-y-0.5">
          <div className="mx-auto w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-0.5">
            <Lock className="h-4 w-4" />
          </div>
          <DialogTitle className="text-base font-bold text-foreground">
            {mode === 'setup'
              ? 'Thiết lập mã PIN giao dịch'
              : mode === 'qr'
                ? 'Quét QR bằng App FinVault'
                : title}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {mode === 'setup'
              ? 'Tạo mã PIN 6 chữ số lần đầu để xác thực các giao dịch của bạn.'
              : mode === 'qr'
                ? 'Mở app FinVault trên điện thoại, quét mã này và nhập mã PIN trên điện thoại để hoàn tất.'
                : description}
          </DialogDescription>
        </DialogHeader>

        {/* Thông tin số tiền giao dịch nếu có */}
        {hasBoundOrder && (
          <div className="px-3 py-2 rounded-xl bg-muted/40 border border-border/60 flex items-center justify-between text-xs">
            <span className="text-muted-foreground font-medium">Số tiền thanh toán:</span>
            <span className="font-extrabold text-primary text-sm tracking-tight">
              {formatVndExact(amount)} ₫
            </span>
          </div>
        )}

        {canUseQr && mode !== 'setup' && (
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/60 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('verify')
                setErrorMsg(null)
              }}
              className={`cursor-pointer rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                mode === 'verify'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Nhập PIN trên Web
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('qr')
                setErrorMsg(null)
              }}
              className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                mode === 'qr'
                  ? 'bg-card text-primary shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>Quét QR trên App</span>
            </button>
          </div>
        )}

        {/* Trạng thái bị khóa PIN_LOCKED */}
        {isLocked ? (
          <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-center space-y-2">
            <div className="flex items-center justify-center gap-1.5 text-destructive font-semibold text-sm">
              <AlertTriangle className="h-4 w-4" />
              <span>Tài khoản tạm khóa giao dịch</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {lockedUntil === 'unknown' ? 'Chưa tải được thời điểm mở khóa. Vui lòng thử lại sau.' : (
                <>Vui lòng thử lại sau: <strong className="text-foreground">{formatCountdown(lockCountdown)}</strong></>
              )}
            </p>
            {lockedUntil === 'unknown' && (
              <Button type="button" variant="outline" size="sm" disabled={isLoading}
                onClick={() => void refreshLock()}>
                Kiểm tra lại trạng thái khóa
              </Button>
            )}
          </div>
        ) : mode === 'setup' ? (
          <form onSubmit={(e) => void handleSetupPin(e)} className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="modal-setup-pin">Mã PIN mới (6 chữ số)</Label>
                {activeSetupField === 'pin' && (
                  <span className="text-[11px] font-medium text-primary">Đang nhập</span>
                )}
              </div>
              <Input
                ref={setupPinRef}
                id="modal-setup-pin"
                type={showSetupPin ? 'text' : 'password'}
                inputMode="numeric"
                maxLength={6}
                value={setupPin}
                disabled={isLoading}
                onFocus={() => setActiveSetupField('pin')}
                onClick={() => setActiveSetupField('pin')}
                onChange={(e) => {
                  const next = e.target.value.replace(/\D/g, '').slice(0, 6)
                  setSetupPin(next)
                  setErrorMsg(null)
                  if (next.length === 6) {
                    setActiveSetupField('confirm')
                    setupConfirmRef.current?.focus()
                  }
                }}
                placeholder="Nhập 6 chữ số"
                className={activeSetupField === 'pin' ? 'border-primary ring-2 ring-primary/15' : undefined}
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="modal-setup-confirm-pin">Xác nhận mã PIN</Label>
                {activeSetupField === 'confirm' && (
                  <span className="text-[11px] font-medium text-primary">Đang nhập</span>
                )}
              </div>
              <Input
                ref={setupConfirmRef}
                id="modal-setup-confirm-pin"
                type={showSetupPin ? 'text' : 'password'}
                inputMode="numeric"
                maxLength={6}
                value={setupConfirmPin}
                disabled={isLoading}
                onFocus={() => setActiveSetupField('confirm')}
                onClick={() => setActiveSetupField('confirm')}
                onChange={(e) => {
                  setSetupConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                  setErrorMsg(null)
                }}
                placeholder="Nhập lại 6 chữ số"
                className={activeSetupField === 'confirm' ? 'border-primary ring-2 ring-primary/15' : undefined}
              />
            </div>

            <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
              <span>Chạm vào ô hoặc dùng phím số bên dưới</span>
              <button
                type="button"
                onClick={() => setShowSetupPin((prev) => !prev)}
                className="flex items-center gap-1 text-primary hover:underline font-medium cursor-pointer"
              >
                {showSetupPin ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                <span>{showSetupPin ? 'Ẩn mã PIN' : 'Hiện mã PIN'}</span>
              </button>
            </div>

            <PinKeypad onKey={handleSetupVirtualKey} disabled={isLocked || isLoading} />

            {errorMsg && (
              <div role="alert" className="p-2.5 rounded-lg bg-destructive/10 border border-destructive/20 text-xs text-destructive text-center font-medium">
                {errorMsg}
              </div>
            )}
            <div className="flex gap-2 pt-1">
              <Button type="submit" className="flex-1 cursor-pointer" disabled={isLoading}>
                {isLoading ? 'Đang thiết lập…' : 'Lưu mã PIN & tiếp tục'}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="cursor-pointer"
                disabled={isLoading}
                onClick={() => {
                  setMode('verify')
                  setErrorMsg(null)
                }}
              >
                Quay lại
              </Button>
            </div>
          </form>
        ) : mode === 'qr' && canUseQr ? (
          <div className="space-y-4 text-center py-1">
            <div className="mx-auto inline-flex rounded-2xl border-2 border-primary/20 bg-white p-4 shadow-xs">
              <QRCodeSVG
                value={qrPayload}
                size={188}
                level="M"
                marginSize={2}
                title="Mã QR xác nhận thanh toán FinVault"
                role="img"
                aria-label="Mã QR xác nhận thanh toán FinVault"
              />
            </div>
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>
                  {remoteStatus === 'PROCESSING'
                    ? 'Đang xử lý giao dịch từ điện thoại…'
                    : 'Đang chờ bạn quét mã & xác nhận trên App…'}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground flex items-center justify-center gap-1">
                <Smartphone className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Đăng nhập cùng tài khoản trên App FinVault → Quét mã → Nhập PIN.</span>
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* 6 Ô NHẬP MÃ PIN */}
            <div className="flex justify-center items-center gap-2 sm:gap-3 py-2">
              {pin.map((digit, index) => (
                <div key={index} className="relative">
                  <input
                    ref={(el) => {
                      inputRefs.current[index] = el
                    }}
                    autoFocus={index === 0}
                    aria-label={`Chữ số PIN ${index + 1}`}
                    type="text"
                    name={`finvault-pin-digit-${index}`}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    disabled={isLocked || isLoading}
                    onChange={(e) => handleDigitChange(index, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(index, e)}
                    onPaste={handlePaste}
                    className={`w-10 h-11 sm:w-11 sm:h-12 text-center text-lg font-bold rounded-xl border bg-surface-container-lowest outline-none transition-all duration-150 ${
                      showPin ? 'text-foreground' : 'text-transparent caret-primary'
                    } ${
                      digit
                        ? 'border-primary ring-2 ring-primary/15'
                        : 'border-input focus:border-primary focus:ring-2 focus:ring-primary/20'
                    } ${errorMsg ? 'border-destructive ring-destructive/20' : ''}`}
                  />
                  {/* Hiệu ứng chấm tròn nếu đang che mật khẩu và có giá trị */}
                  {!showPin && digit && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="h-3 w-3 rounded-full bg-primary" />
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Nút bật/tắt hiển thị mã PIN */}
            <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
              <div className="flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-success" />
                <span>Xác thực PIN qua hệ thống</span>
              </div>
              <button
                type="button"
                onClick={() => setShowPin(!showPin)}
                className="flex items-center gap-1 text-primary hover:underline font-medium cursor-pointer"
              >
                {showPin ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                <span>{showPin ? 'Ẩn mã PIN' : 'Hiện mã PIN'}</span>
              </button>
            </div>

            {/* Thông báo lỗi nếu có */}
            {errorMsg && (
              <div role="alert" className="p-2.5 rounded-lg bg-destructive/10 border border-destructive/20 text-xs text-destructive text-center font-medium animate-shake">
                {errorMsg}
              </div>
            )}

            {/* BÀN PHÍM SỐ ẢO ON-SCREEN BẢO MẬT */}
            <PinKeypad onKey={handleVirtualKey} disabled={isLocked || isLoading} />
          </div>
        )}

        {mode === 'forgot' && (
          <div className="space-y-4">
            {forgotNotice && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                {forgotNotice}
              </div>
            )}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-foreground">Mã OTP (gửi về email)</label>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  disabled={isLoading}
                  onClick={async () => {
                    setIsLoading(true)
                    setErrorMsg(null)
                    try {
                      const res = await authApi.forgotPin()
                      setForgotNotice(res.message)
                    } catch (err) {
                      setErrorMsg(errorMessage(err))
                    } finally {
                      setIsLoading(false)
                    }
                  }}
                  className="h-auto p-0 text-xs text-primary cursor-pointer"
                >
                  Gửi lại OTP
                </Button>
              </div>
              <Input
                value={forgotOtp}
                onChange={(e) => setForgotOtp(e.target.value.toUpperCase())}
                placeholder="Nhập mã OTP 6 ký tự"
                maxLength={12}
                disabled={isLoading}
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-foreground">Mã PIN mới (6 số)</label>
              <Input
                type="password"
                inputMode="numeric"
                value={forgotNewPin}
                onChange={(e) => setForgotNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Nhập 6 chữ số"
                maxLength={6}
                disabled={isLoading}
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-foreground">Xác nhận mã PIN mới</label>
              <Input
                type="password"
                inputMode="numeric"
                value={forgotConfirmPin}
                onChange={(e) => setForgotConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Nhập lại 6 chữ số"
                maxLength={6}
                disabled={isLoading}
              />
            </div>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1 cursor-pointer"
                disabled={isLoading}
                onClick={() => {
                  setMode('verify')
                  setErrorMsg(null)
                  setForgotNotice(null)
                }}
              >
                Quay lại
              </Button>
              <Button
                type="button"
                className="flex-1 cursor-pointer"
                disabled={isLoading || !forgotOtp.trim() || forgotNewPin.length !== 6 || forgotConfirmPin.length !== 6}
                onClick={async () => {
                  if (forgotNewPin !== forgotConfirmPin) {
                    setErrorMsg('Xác nhận mã PIN mới không trùng khớp')
                    return
                  }
                  setIsLoading(true)
                  setErrorMsg(null)
                  try {
                    await authApi.resetPin({
                      otp: forgotOtp.trim(),
                      newPin: forgotNewPin,
                      confirmNewPin: forgotConfirmPin
                    })
                    setHasPin(true)
                    setForgotOtp('')
                    setForgotNewPin('')
                    setForgotConfirmPin('')
                    setForgotNotice(null)
                    setMode('verify')
                  } catch (err) {
                    setErrorMsg(errorMessage(err))
                  } finally {
                    setIsLoading(false)
                  }
                }}
              >
                {isLoading ? 'Đang xử lý...' : 'Đặt lại mã PIN'}
              </Button>
            </div>
          </div>
        )}

        {/* Close PIN verification without cancelling the server order */}
        <div className="pt-2 flex items-center justify-center gap-3">
          {!isLocked && mode === 'verify' && hasPin === false && (
            <Button
              type="button"
              variant="link"
              size="sm"
              onClick={() => {
                setMode('setup')
                setErrorMsg(null)
              }}
              className="text-xs text-primary cursor-pointer"
            >
              Chưa có mã PIN? Thiết lập ngay
            </Button>
          )}
          {!isLocked && mode === 'verify' && hasPin === true && (
            <Button
              type="button"
              variant="link"
              size="sm"
              disabled={isLoading}
              onClick={async () => {
                setIsLoading(true)
                setErrorMsg(null)
                setForgotNotice(null)
                try {
                  const res = await authApi.forgotPin()
                  setForgotNotice(res.message)
                  setMode('forgot')
                } catch (err) {
                  setErrorMsg(errorMessage(err))
                } finally {
                  setIsLoading(false)
                }
              }}
              className="text-xs text-primary cursor-pointer"
            >
              Quên mã PIN?
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClose}
            className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
          >
            Đóng xác thực
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default PinModal
