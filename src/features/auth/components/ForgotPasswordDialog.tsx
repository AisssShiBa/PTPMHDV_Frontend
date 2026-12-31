import { useRef, useState } from 'react'
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, Mail } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { errorMessage } from '@/lib/apiResponse'
import { useForgotPassword, useResetPassword } from '../api/auth.queries'
import { forgotPasswordSchema, resetPasswordSchema } from '../schemas/auth.schema'

interface ForgotPasswordDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const sanitizeResetCode = (value: string) =>
  value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6)

export function ForgotPasswordDialog({ open, onOpenChange }: ForgotPasswordDialogProps) {
  const [step, setStep] = useState<'request' | 'reset'>('request')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [formError, setFormError] = useState('')
  const submittingRef = useRef(false)

  const forgotPassword = useForgotPassword()
  const resetPassword = useResetPassword()

  const resetState = () => {
    setStep('request')
    setEmail('')
    setCode('')
    setNewPassword('')
    setConfirmNewPassword('')
    setShowPassword(false)
    setFormError('')
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetState()
    }
    onOpenChange(nextOpen)
  }

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submittingRef.current || forgotPassword.isPending) return

    const parsed = forgotPasswordSchema.safeParse({ email })
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Địa chỉ email không hợp lệ.')
      return
    }

    setFormError('')
    submittingRef.current = true
    try {
      await forgotPassword.mutateAsync({ email: parsed.data.email })
      setEmail(parsed.data.email)
      setCode('')
      setStep('reset')
      toast.success('Nếu email đã đăng ký, mã xác nhận 6 ký tự đã được gửi.')
    } catch (error) {
      setFormError(errorMessage(error))
    } finally {
      submittingRef.current = false
    }
  }

  const handleResendCode = async () => {
    if (submittingRef.current || forgotPassword.isPending) return
    const parsed = forgotPasswordSchema.safeParse({ email })
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Địa chỉ email không hợp lệ.')
      return
    }

    setFormError('')
    submittingRef.current = true
    try {
      await forgotPassword.mutateAsync({ email: parsed.data.email })
      setCode('')
      toast.success('Đã gửi lại mã xác nhận 6 ký tự về email của bạn.')
    } catch (error) {
      setFormError(errorMessage(error))
    } finally {
      submittingRef.current = false
    }
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submittingRef.current || resetPassword.isPending) return

    const parsed = resetPasswordSchema.safeParse({
      email,
      code,
      newPassword,
      confirmNewPassword
    })
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Thông tin đặt lại mật khẩu chưa hợp lệ.')
      return
    }

    setFormError('')
    submittingRef.current = true
    try {
      await resetPassword.mutateAsync(parsed.data)
      toast.success('Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.')
      handleOpenChange(false)
    } catch (error) {
      setFormError(errorMessage(error))
    } finally {
      submittingRef.current = false
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {step === 'request' ? 'Quên mật khẩu' : 'Nhập mã xác nhận & mật khẩu mới'}
          </DialogTitle>
          <DialogDescription>
            {step === 'request'
              ? 'Nhập địa chỉ email đã đăng ký để nhận mã xác nhận gồm 6 ký tự (chữ và số).'
              : `Nhập mã xác nhận 6 ký tự đã gửi tới ${email} và đặt mật khẩu mới.`}
          </DialogDescription>
        </DialogHeader>

        {step === 'request' ? (
          <form onSubmit={(e) => void handleSendCode(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="forgot-email">Địa chỉ email</Label>
              <div className="relative">
                <Mail aria-hidden="true" className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  placeholder="Ví dụ: tenban@gmail.com"
                  className="h-11 pl-10"
                  disabled={forgotPassword.isPending}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            {formError && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {formError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                disabled={forgotPassword.isPending}
                onClick={() => handleOpenChange(false)}
              >
                Hủy
              </Button>
              <Button type="submit" loading={forgotPassword.isPending}>
                Gửi mã xác nhận
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={(e) => void handleResetPassword(e)} className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-xs">
              <span className="truncate text-muted-foreground">{email}</span>
              <button
                type="button"
                className="ml-2 shrink-0 font-medium text-primary hover:underline"
                disabled={resetPassword.isPending || forgotPassword.isPending}
                onClick={() => {
                  setStep('request')
                  setFormError('')
                }}
              >
                <span className="inline-flex items-center gap-1">
                  <ArrowLeft aria-hidden="true" className="h-3 w-3" />
                  Đổi email
                </span>
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="reset-code">Mã xác nhận (6 ký tự chữ & số)</Label>
                <button
                  type="button"
                  className="text-xs font-medium text-primary hover:underline disabled:opacity-50"
                  disabled={forgotPassword.isPending || resetPassword.isPending}
                  onClick={() => void handleResendCode()}
                >
                  {forgotPassword.isPending ? 'Đang gửi lại…' : 'Gửi lại mã'}
                </button>
              </div>
              <div className="relative">
                <KeyRound aria-hidden="true" className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="reset-code"
                  type="text"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="Ví dụ: A7K9M2"
                  className="h-11 pl-10 font-mono uppercase tracking-[0.25em]"
                  disabled={resetPassword.isPending}
                  value={code}
                  onChange={(e) => setCode(sanitizeResetCode(e.target.value))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reset-new-password">Mật khẩu mới</Label>
              <div className="relative">
                <Lock aria-hidden="true" className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="reset-new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Ít nhất 6 ký tự"
                  className="h-11 pl-10 pr-11"
                  disabled={resetPassword.isPending}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={resetPassword.isPending}
                  aria-label="Ẩn hoặc hiện mật khẩu mới"
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-0 top-0 h-11 w-11"
                >
                  {showPassword ? <EyeOff aria-hidden="true" className="h-4 w-4" /> : <Eye aria-hidden="true" className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reset-confirm-password">Xác nhận mật khẩu mới</Label>
              <div className="relative">
                <Lock aria-hidden="true" className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="reset-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Nhập lại mật khẩu mới"
                  className="h-11 pl-10"
                  disabled={resetPassword.isPending}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                />
              </div>
            </div>

            {formError && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {formError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                disabled={resetPassword.isPending}
                onClick={() => handleOpenChange(false)}
              >
                Hủy
              </Button>
              <Button type="submit" loading={resetPassword.isPending}>
                Đặt lại mật khẩu
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

export default ForgotPasswordDialog
