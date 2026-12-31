import { useEffect, useRef, useState } from 'react'
import { AlertCircle, ArrowRight, CheckCircle2, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/apiResponse'
import { useVerifySignUpEmail } from '../api/auth.queries'
import type { User } from '../types/auth.types'

interface VerifyEmailPanelProps {
  token: string | null
  onGoSignIn: (username?: string) => void
  onGoSignUp: () => void
}

export function VerifyEmailPanel({ token, onGoSignIn, onGoSignUp }: VerifyEmailPanelProps) {
  const verify = useVerifySignUpEmail()
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>(() =>
    token && token.trim().length > 0 ? 'loading' : 'error'
  )
  const [verifiedUser, setVerifiedUser] = useState<User | null>(null)
  const [errMsg, setErrMsg] = useState(() =>
    token && token.trim().length > 0 ? '' : 'Liên kết xác nhận tài khoản không hợp lệ hoặc bị thiếu.'
  )
  const triggeredRef = useRef(false)

  useEffect(() => {
    const trimmed = token?.trim()
    if (!trimmed || triggeredRef.current) return
    triggeredRef.current = true

    verify
      .mutateAsync(trimmed)
      .then((user) => {
        setVerifiedUser(user)
        setStatus('success')
      })
      .catch((error: unknown) => {
        setErrMsg(errorMessage(error))
        setStatus('error')
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  if (status === 'loading') {
    return (
      <div className="space-y-4 py-4 text-center" role="status" aria-live="polite">
        <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Loader2 aria-hidden="true" className="h-7 w-7 animate-spin" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-foreground">Đang xác nhận tài khoản…</h2>
          <p className="text-sm text-muted-foreground">
            Vui lòng đợi trong giây lát để hệ thống kích hoạt ví FinVault của bạn.
          </p>
        </div>
      </div>
    )
  }

  if (status === 'success') {
    return (
      <div className="space-y-5 py-2 text-center" role="status" aria-live="polite">
        <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
          <CheckCircle2 aria-hidden="true" className="h-7 w-7" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-xl font-bold text-foreground">Tạo tài khoản thành công!</h2>
          <p className="text-sm text-muted-foreground">
            Email{' '}
            <span className="font-semibold text-foreground">{verifiedUser?.email}</span> đã được xác nhận.
            Bạn có thể đăng nhập vào ví FinVault ngay bây giờ.
          </p>
        </div>
        <Button
          type="button"
          size="lg"
          className="w-full font-semibold"
          onClick={() => onGoSignIn(verifiedUser?.username)}
        >
          <span>Đăng nhập ngay</span>
          <ArrowRight aria-hidden="true" className="ml-2 h-4 w-4" />
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-5 py-2 text-center" role="alert">
      <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive border border-destructive/20">
        <AlertCircle aria-hidden="true" className="h-7 w-7" />
      </div>
      <div className="space-y-1.5">
        <h2 className="text-lg font-bold text-foreground">Không thể xác nhận tài khoản</h2>
        <p className="text-sm text-destructive">{errMsg}</p>
      </div>
      <div className="flex flex-col gap-2">
        <Button type="button" size="lg" className="w-full font-semibold" onClick={onGoSignUp}>
          Đăng ký lại
        </Button>
        <Button type="button" variant="outline" className="w-full" onClick={() => onGoSignIn()}>
          Về trang đăng nhập
        </Button>
      </div>
    </div>
  )
}

export default VerifyEmailPanel
