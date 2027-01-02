import { useRef, useState } from 'react'
import { KeyRound, Lock, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { errorMessage } from '@/lib/apiResponse'
import { useChangePin, usePinStatus, useSetupPin } from '../api/auth.queries'
import { authApi } from '../api/auth.api'
import { changePinSchema, setupPinSchema } from '../schemas/auth.schema'
import { useAuthStore } from '../stores/useAuthStore'

const onlyDigits = (value: string) => value.replace(/\D/g, '').slice(0, 6)

export function PinSecurityCard() {
  const userId = useAuthStore((state) => state.user?.id)
  const pinStatus = usePinStatus(userId)
  const setupPin = useSetupPin(userId)
  const changePin = useChangePin(userId)

  const [editing, setEditing] = useState(false)
  const [forgotMode, setForgotMode] = useState(false)
  const [forgotOtp, setForgotOtp] = useState('')
  const [forgotNotice, setForgotNotice] = useState('')
  const [forgotLoading, setForgotLoading] = useState(false)
  const [pin, setPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [oldPin, setOldPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [confirmNewPin, setConfirmNewPin] = useState('')
  const [formError, setFormError] = useState('')
  const submittingRef = useRef(false)

  const resetFields = () => {
    setPin('')
    setConfirmPin('')
    setOldPin('')
    setNewPin('')
    setConfirmNewPin('')
    setForgotOtp('')
    setForgotNotice('')
    setFormError('')
  }

  const handleStartForgot = async () => {
    if (forgotLoading) return
    setFormError('')
    setForgotNotice('')
    setForgotLoading(true)
    try {
      const res = await authApi.forgotPin()
      setForgotNotice(res.message)
      setEditing(false)
      setForgotMode(true)
    } catch (error) {
      setFormError(errorMessage(error))
    } finally {
      setForgotLoading(false)
    }
  }

  const handleResetByOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    if (forgotLoading) return
    if (!forgotOtp.trim()) {
      setFormError('Vui lòng nhập mã OTP đã gửi về email.')
      return
    }
    if (!/^\d{6}$/.test(newPin)) {
      setFormError('Mã PIN mới phải gồm đúng 6 chữ số.')
      return
    }
    if (newPin !== confirmNewPin) {
      setFormError('Xác nhận mã PIN mới không trùng khớp.')
      return
    }

    setFormError('')
    setForgotLoading(true)
    try {
      await authApi.resetPin({
        otp: forgotOtp.trim(),
        newPin,
        confirmNewPin
      })
      toast.success('Đã đặt lại mã PIN giao dịch thành công')
      resetFields()
      setForgotMode(false)
      void pinStatus.refetch()
    } catch (error) {
      setFormError(errorMessage(error))
    } finally {
      setForgotLoading(false)
    }
  }

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submittingRef.current || setupPin.isPending) return

    const parsed = setupPinSchema.safeParse({ pin, confirmPin })
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Mã PIN không hợp lệ.')
      return
    }

    setFormError('')
    submittingRef.current = true
    try {
      await setupPin.mutateAsync(parsed.data)
      toast.success('Đã thiết lập mã PIN giao dịch thành công')
      resetFields()
      setEditing(false)
    } catch (error) {
      setFormError(errorMessage(error))
    } finally {
      submittingRef.current = false
    }
  }

  const handleChange = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submittingRef.current || changePin.isPending) return

    const parsed = changePinSchema.safeParse({ oldPin, newPin, confirmNewPin })
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Thông tin đổi mã PIN chưa hợp lệ.')
      return
    }

    setFormError('')
    submittingRef.current = true
    try {
      await changePin.mutateAsync(parsed.data)
      toast.success('Đã đổi mã PIN giao dịch thành công')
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
  const showSetupForm = pinStatus.isSuccess && !hasPin

  return (
    <Card className="h-fit">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="h-4 w-4 text-primary" />
            Mã PIN giao dịch
          </CardTitle>
          {pinStatus.isSuccess && (
            <Badge variant={hasPin ? 'secondary' : 'outline'} className="text-[11px]">
              {hasPin ? 'Đã thiết lập' : 'Chưa thiết lập'}
            </Badge>
          )}
        </div>
        <CardDescription>
          Dùng để xác thực chuyển tiền P2P, rút tiền và thanh toán tiện ích.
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
          <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive flex items-center gap-2">
            <Lock className="h-4 w-4 shrink-0" />
            <span>Mã PIN đang tạm khóa do nhập sai nhiều lần. Vui lòng thử lại sau.</span>
          </div>
        )}

        {showSetupForm && (
          <form onSubmit={(e) => void handleSetup(e)} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="setup-pin">Mã PIN mới (6 chữ số)</Label>
              <Input
                id="setup-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(onlyDigits(e.target.value))}
                placeholder="Nhập 6 chữ số"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="setup-confirm-pin">Xác nhận mã PIN</Label>
              <Input
                id="setup-confirm-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={confirmPin}
                onChange={(e) => setConfirmPin(onlyDigits(e.target.value))}
                placeholder="Nhập lại 6 chữ số"
              />
            </div>
            {formError && (
              <p role="alert" className="text-xs text-destructive font-medium">
                {formError}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={setupPin.isPending || isLocked}>
              {setupPin.isPending ? 'Đang thiết lập…' : 'Thiết lập mã PIN'}
            </Button>
          </form>
        )}

        {hasPin && !editing && !forgotMode && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/30 p-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>Mã PIN 6 số đã sẵn sàng cho giao dịch.</span>
              </div>
              <div className="flex items-center gap-1.5">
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
                  Đổi mã PIN
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={forgotLoading}
                  onClick={() => void handleStartForgot()}
                  className="text-xs text-primary"
                >
                  {forgotLoading ? 'Đang gửi…' : 'Quên mã PIN?'}
                </Button>
              </div>
            </div>
            {formError && (
              <p role="alert" className="text-xs text-destructive font-medium">
                {formError}
              </p>
            )}
          </div>
        )}

        {hasPin && editing && !forgotMode && (
          <form onSubmit={(e) => void handleChange(e)} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="old-pin">Mã PIN hiện tại</Label>
              <Input
                id="old-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={oldPin}
                onChange={(e) => setOldPin(onlyDigits(e.target.value))}
                placeholder="6 chữ số hiện tại"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-pin">Mã PIN mới</Label>
              <Input
                id="new-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPin}
                onChange={(e) => setNewPin(onlyDigits(e.target.value))}
                placeholder="6 chữ số mới"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm-new-pin">Xác nhận mã PIN mới</Label>
              <Input
                id="confirm-new-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={confirmNewPin}
                onChange={(e) => setConfirmNewPin(onlyDigits(e.target.value))}
                placeholder="Nhập lại 6 chữ số mới"
              />
            </div>
            {formError && (
              <p role="alert" className="text-xs text-destructive font-medium">
                {formError}
              </p>
            )}
            <div className="flex items-center gap-2">
              <Button type="submit" size="sm" className="flex-1" disabled={changePin.isPending}>
                {changePin.isPending ? 'Đang lưu…' : 'Lưu mã PIN mới'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="link"
                disabled={forgotLoading}
                onClick={() => void handleStartForgot()}
                className="text-xs text-primary px-2"
              >
                Quên mã PIN?
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={changePin.isPending}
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

        {hasPin && forgotMode && (
          <form onSubmit={(e) => void handleResetByOtp(e)} className="space-y-3">
            {forgotNotice && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                {forgotNotice}
              </div>
            )}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="forgot-pin-otp">Mã OTP (gửi về email)</Label>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  disabled={forgotLoading}
                  onClick={() => void handleStartForgot()}
                  className="h-auto p-0 text-xs text-primary"
                >
                  Gửi lại OTP
                </Button>
              </div>
              <Input
                id="forgot-pin-otp"
                value={forgotOtp}
                onChange={(e) => setForgotOtp(e.target.value.toUpperCase())}
                placeholder="Nhập mã OTP 6 ký tự"
                maxLength={12}
                disabled={forgotLoading}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="forgot-new-pin">Mã PIN mới (6 chữ số)</Label>
              <Input
                id="forgot-new-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPin}
                onChange={(e) => setNewPin(onlyDigits(e.target.value))}
                placeholder="6 chữ số mới"
                disabled={forgotLoading}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="forgot-confirm-pin">Xác nhận mã PIN mới</Label>
              <Input
                id="forgot-confirm-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={confirmNewPin}
                onChange={(e) => setConfirmNewPin(onlyDigits(e.target.value))}
                placeholder="Nhập lại 6 chữ số mới"
                disabled={forgotLoading}
              />
            </div>
            {formError && (
              <p role="alert" className="text-xs text-destructive font-medium">
                {formError}
              </p>
            )}
            <div className="flex gap-2">
              <Button type="submit" size="sm" className="flex-1" disabled={forgotLoading}>
                {forgotLoading ? 'Đang đặt lại…' : 'Đặt lại mã PIN'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={forgotLoading}
                onClick={() => {
                  resetFields()
                  setForgotMode(false)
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

export default PinSecurityCard

