import { useRef, useState } from 'react'
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { errorMessage } from '@/lib/apiResponse'
import { useChangePassword, usePinStatus } from '../api/auth.queries'
import { changePasswordByPinSchema } from '../schemas/auth.schema'
import { useAuthStore } from '../stores/useAuthStore'

const onlyDigits = (value: string) => value.replace(/\D/g, '').slice(0, 6)

export function PasswordSecurityCard() {
  const userId = useAuthStore((state) => state.user?.id)
  const pinStatus = usePinStatus(userId)
  const changePassword = useChangePassword(userId)

  const [editing, setEditing] = useState(false)
  const [pin, setPin] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [formError, setFormError] = useState('')
  const submittingRef = useRef(false)

  const resetFields = () => {
    setPin('')
    setNewPassword('')
    setConfirmNewPassword('')
    setShowPassword(false)
    setFormError('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submittingRef.current || changePassword.isPending) return

    const parsed = changePasswordByPinSchema.safeParse({
      pin,
      newPassword,
      confirmNewPassword
    })
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Thông tin đổi mật khẩu chưa hợp lệ.')
      return
    }

    setFormError('')
    submittingRef.current = true
    try {
      await changePassword.mutateAsync(parsed.data)
      toast.success('Đã đổi mật khẩu đăng nhập thành công')
      resetFields()
      setEditing(false)
    } catch (error) {
      setFormError(errorMessage(error))
    } finally {
      submittingRef.current = false
    }
  }

  const hasPin = pinStatus.data?.hasPin === true
  const isLocked = pinStatus.data?.isLocked === true

  return (
    <Card className="h-fit">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Lock className="h-4 w-4 text-primary" />
          Đổi mật khẩu đăng nhập
        </CardTitle>
        <CardDescription>
          Xác thực bằng mã PIN giao dịch 6 chữ số để đặt mật khẩu mới.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {pinStatus.isLoading && (
          <p className="text-xs text-muted-foreground">Đang kiểm tra trạng thái mã PIN…</p>
        )}

        {pinStatus.isError && (
          <p role="alert" className="text-xs text-destructive">
            {errorMessage(pinStatus.error)}
          </p>
        )}

        {isLocked && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive">
            <Lock className="h-4 w-4 shrink-0" />
            <span>Mã PIN đang tạm khóa do nhập sai nhiều lần. Vui lòng thử lại sau.</span>
          </div>
        )}

        {pinStatus.isSuccess && !hasPin && (
          <p className="rounded-lg border border-border/70 bg-muted/30 p-3 text-xs text-muted-foreground">
            Bạn cần thiết lập mã PIN giao dịch ở khung phía trên trước khi đổi mật khẩu.
          </p>
        )}

        {hasPin && !editing && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/30 p-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>Đổi mật khẩu nhanh chỉ cần mã PIN 6 số.</span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isLocked}
              onClick={() => {
                resetFields()
                setEditing(true)
              }}
            >
              Đổi mật khẩu
            </Button>
          </div>
        )}

        {hasPin && editing && (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="change-password-pin">Mã PIN giao dịch (6 chữ số)</Label>
              <Input
                id="change-password-pin"
                type="text"
                name="finvault-change-password-pin"
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                inputMode="numeric"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(onlyDigits(e.target.value))}
                placeholder="Nhập 6 chữ số mã PIN"
                disabled={changePassword.isPending}
                style={{ WebkitTextSecurity: 'disc' } as React.CSSProperties}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="change-password-new">Mật khẩu mới</Label>
              <div className="relative">
                <Input
                  id="change-password-new"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Ít nhất 6 ký tự"
                  className="pr-10"
                  disabled={changePassword.isPending}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={changePassword.isPending}
                  aria-label="Ẩn hoặc hiện mật khẩu mới"
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-0 top-0 h-full w-10"
                >
                  {showPassword ? <EyeOff aria-hidden="true" className="h-4 w-4" /> : <Eye aria-hidden="true" className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="change-password-confirm">Xác nhận mật khẩu mới</Label>
              <Input
                id="change-password-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu mới"
                disabled={changePassword.isPending}
              />
            </div>

            {formError && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {formError}
              </p>
            )}

            <div className="flex gap-2">
              <Button type="submit" size="sm" className="flex-1" disabled={changePassword.isPending || isLocked}>
                {changePassword.isPending ? 'Đang lưu…' : 'Lưu mật khẩu mới'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={changePassword.isPending}
                onClick={() => {
                  resetFields()
                  setEditing(false)
                }}
              >
                Hủy
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  )
}

export default PasswordSecurityCard
