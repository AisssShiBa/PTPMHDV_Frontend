import { useEffect, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { input, output } from 'zod'
import { ArrowLeft, ArrowRight, Eye, EyeOff, Info, KeyRound, Lock, Mail, MailCheck, Phone, RefreshCw, User } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { errorDetails, errorMessage, isApiAxiosError } from '@/lib/apiResponse'
import { useSignUp, useVerifySignUpEmail } from '../api/auth.queries'
import { RESET_CODE_REGEX, registerSchema, toRegisterDto } from '../schemas/auth.schema'
import type { RegisterDto } from '../schemas/auth.schema'

interface SignUpFormProps {
  onRegistered: (username: string) => void
}

type SignUpFieldName = 'lastName' | 'firstName' | 'phone' | 'email' | 'username' | 'password' | 'confirmPassword'

const SIGNUP_FIELD_NAMES = new Set<SignUpFieldName>([
  'lastName',
  'firstName',
  'phone',
  'email',
  'username',
  'password',
  'confirmPassword'
])

const DUPLICATE_FIELD_MESSAGES: Partial<Record<SignUpFieldName, string>> = {
  phone: 'Số điện thoại này đã được đăng ký.',
  email: 'Địa chỉ Gmail này đã được đăng ký.',
  username: 'Tên đăng nhập này đã được sử dụng.'
}

function isSignUpField(key: string): key is SignUpFieldName {
  return SIGNUP_FIELD_NAMES.has(key as SignUpFieldName)
}

function applyServerFieldErrors(
  error: unknown,
  setError: (name: SignUpFieldName, err: { type: string; message: string }) => void,
  setFocus: (name: SignUpFieldName) => void
): boolean {
  let matchedFirst: SignUpFieldName | null = null
  const details = errorDetails<{ fields?: Record<string, string>; field?: string }>(error)

  if (details?.fields && typeof details.fields === 'object') {
    for (const [key, msg] of Object.entries(details.fields)) {
      if (isSignUpField(key) && typeof msg === 'string' && msg.trim()) {
        setError(key, { type: 'server', message: msg })
        if (!matchedFirst) matchedFirst = key
      }
    }
  }

  if (details?.field && isSignUpField(details.field)) {
    setError(details.field, {
      type: 'server',
      message: DUPLICATE_FIELD_MESSAGES[details.field] || 'Thông tin này chưa hợp lệ.'
    })
    if (!matchedFirst) matchedFirst = details.field
  }

  // Fallback for server messages formatted as "<field>: <message>" or Vietnamese duplicate hints
  if (!matchedFirst && isApiAxiosError(error)) {
    const rawMsg = error.response?.data?.error?.message || ''
    const prefixMatch = rawMsg.match(/^([a-zA-Z]+):\s*(.+)$/)
    if (prefixMatch && isSignUpField(prefixMatch[1])) {
      setError(prefixMatch[1], { type: 'server', message: prefixMatch[2] })
      matchedFirst = prefixMatch[1]
    } else if (/số điện thoại|\bphone\b/i.test(rawMsg)) {
      setError('phone', { type: 'server', message: DUPLICATE_FIELD_MESSAGES.phone! })
      matchedFirst = 'phone'
    } else if (/gmail|\bemail\b/i.test(rawMsg)) {
      setError('email', { type: 'server', message: DUPLICATE_FIELD_MESSAGES.email! })
      matchedFirst = 'email'
    } else if (/tên đăng nhập|\busername\b/i.test(rawMsg)) {
      setError('username', { type: 'server', message: DUPLICATE_FIELD_MESSAGES.username! })
      matchedFirst = 'username'
    }
  }

  if (matchedFirst) {
    setFocus(matchedFirst)
    return true
  }
  return false
}

function useSignUpForm(onRegistered: SignUpFormProps['onRegistered']) {
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [pendingDto, setPendingDto] = useState<RegisterDto | null>(null)
  const [verifyCode, setVerifyCode] = useState('')
  const [verifyError, setVerifyError] = useState('')
  const [cooldownSeconds, setCooldownSeconds] = useState(0)
  const submitting = useRef(false)
  const verifying = useRef(false)
  const mutation = useSignUp()
  const verifyMutation = useVerifySignUpEmail()
  const form = useForm<input<typeof registerSchema>, unknown, output<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      lastName: '',
      firstName: '',
      phone: '',
      email: '',
      username: '',
      password: '',
      confirmPassword: '',
      terms: true
    }
  })
  const password = useWatch({ control: form.control, name: 'password' }) || ''

  useEffect(() => {
    if (cooldownSeconds <= 0) return
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldownSeconds])

  const sendRegistration = async (dto: RegisterDto, isResend = false) => {
    if (submitting.current) return
    submitting.current = true
    try {
      const result = await mutation.mutateAsync(dto)
      if ('pendingVerification' in result && result.pendingVerification) {
        setPendingDto(dto)
        setVerifyCode('')
        setVerifyError('')
        setCooldownSeconds(60)
        toast.success(
          isResend
            ? 'Đã gửi lại mã xác nhận 6 ký tự tới Gmail của bạn!'
            : 'Đã gửi mã xác nhận 6 ký tự tới Gmail. Vui lòng kiểm tra hộp thư!'
        )
      } else {
        toast.success('Đăng ký tài khoản FinVault thành công!')
        onRegistered(dto.username)
      }
    } catch (error: unknown) {
      applyServerFieldErrors(error, form.setError, form.setFocus)
      toast.error(errorMessage(isApiAxiosError(error) ? error : undefined))
    } finally {
      submitting.current = false
      mutation.reset()
    }
  }

  const submit = async (data: output<typeof registerSchema>) => {
    await sendRegistration(toRegisterDto(data), false)
  }

  const resend = async () => {
    if (!pendingDto || cooldownSeconds > 0) return
    await sendRegistration(pendingDto, true)
  }

  const submitVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pendingDto || verifying.current || verifyMutation.isPending) return

    const normalizedCode = verifyCode.trim().toUpperCase()
    if (!RESET_CODE_REGEX.test(normalizedCode)) {
      setVerifyError('Mã xác nhận phải gồm đúng 6 ký tự chữ và số.')
      return
    }

    setVerifyError('')
    verifying.current = true
    try {
      await verifyMutation.mutateAsync({
        email: pendingDto.email,
        code: normalizedCode
      })
      toast.success('Đăng ký tài khoản FinVault thành công!')
      onRegistered(pendingDto.username)
    } catch (error: unknown) {
      const msg = errorMessage(isApiAxiosError(error) ? error : undefined)
      setVerifyError(msg)
      toast.error(msg)
    } finally {
      verifying.current = false
    }
  }

  return {
    form,
    password,
    pendingDto,
    setPendingDto,
    verifyCode,
    setVerifyCode,
    verifyError,
    setVerifyError,
    cooldownSeconds,
    submit,
    resend,
    submitVerifyCode,
    verifyingCode: verifyMutation.isPending,
    busy: mutation.isPending,
    showPassword,
    setShowPassword,
    showConfirmPassword,
    setShowConfirmPassword
  }
}

type FormController = ReturnType<typeof useSignUpForm>

function passwordStrength(password: string) {
  let score = 0
  if (password.length >= 6) score++
  if (password.length >= 8) score++
  if (/[0-9]/.test(password)) score++
  if (/[A-Z]/.test(password) || /[^A-Za-z0-9]/.test(password)) score++
  if (score <= 1) return { score: 1, label: 'Yếu', color: 'bg-destructive' }
  if (score === 2) return { score: 2, label: 'Trung bình', color: 'bg-amber-500' }
  if (score === 3) return { score: 3, label: 'Khá tốt', color: 'bg-emerald-500' }
  return { score: 4, label: 'Rất mạnh', color: 'bg-primary' }
}

function renderStrength(password: string) {
  if (!password) return null
  const strength = passwordStrength(password)
  return (
    <div className="pt-1 space-y-1">
      <div className="grid grid-cols-4 gap-1.5 h-1.5">
        {[1, 2, 3, 4].map(step => (
          <div
            key={step}
            className={`rounded-full transition-all duration-300 ${step <= strength.score ? strength.color : 'bg-muted'}`}
          />
        ))}
      </div>
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-semibold text-foreground">Độ mạnh: {strength.label}</span>
        <span className="text-muted-foreground">Tối thiểu 6 ký tự</span>
      </div>
    </div>
  )
}

function renderNameFields(controller: FormController) {
  const lastNameError = controller.form.formState.errors.lastName
  const firstNameError = controller.form.formState.errors.firstName
  return (
    <div className="grid grid-cols-2 gap-3 text-left">
      <div className="space-y-1.5">
        <Label htmlFor="lastName" className={`text-xs font-semibold ${lastNameError ? 'text-destructive' : 'text-foreground'}`}>Họ và tên đệm</Label>
        <Input
          id="lastName"
          type="text"
          placeholder="Ví dụ: Nguyễn Văn"
          className="h-11"
          disabled={controller.busy}
          autoComplete="family-name"
          aria-invalid={Boolean(lastNameError)}
          aria-describedby={lastNameError ? 'signup-lastName-error' : undefined}
          {...controller.form.register('lastName')}
        />
        {lastNameError && (
          <p id="signup-lastName-error" role="alert" className="text-xs text-destructive font-medium mt-1">
            {lastNameError.message}
          </p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="firstName" className={`text-xs font-semibold ${firstNameError ? 'text-destructive' : 'text-foreground'}`}>Tên</Label>
        <Input
          id="firstName"
          type="text"
          placeholder="Ví dụ: An"
          className="h-11"
          disabled={controller.busy}
          autoComplete="given-name"
          aria-invalid={Boolean(firstNameError)}
          aria-describedby={firstNameError ? 'signup-firstName-error' : undefined}
          {...controller.form.register('firstName')}
        />
        {firstNameError && (
          <p id="signup-firstName-error" role="alert" className="text-xs text-destructive font-medium mt-1">
            {firstNameError.message}
          </p>
        )}
      </div>
    </div>
  )
}

function renderPhone(controller: FormController) {
  const error = controller.form.formState.errors.phone
  return (
    <div className="space-y-1.5 text-left">
      <Label htmlFor="phone" className={`text-xs font-semibold ${error ? 'text-destructive' : 'text-foreground'}`}>Số điện thoại</Label>
      <div className="relative">
        <Phone aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          id="phone"
          type="tel"
          inputMode="numeric"
          maxLength={10}
          placeholder="Ví dụ: 0912345678"
          className="pl-10 h-11"
          disabled={controller.busy}
          autoComplete="tel"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'signup-phone-error' : 'signup-phone-help'}
          {...controller.form.register('phone')}
        />
      </div>
      {error ? (
        <p id="signup-phone-error" role="alert" className="text-xs text-destructive font-medium mt-1">
          {error.message}
        </p>
      ) : (
        <p id="signup-phone-help" className="text-[11px] text-muted-foreground flex items-center gap-1 mt-1">
          <Info aria-hidden="true" className="h-3 w-3 text-primary shrink-0" />
          <span>Số điện thoại đăng ký sẽ được dùng làm số tài khoản (STK) mặc định.</span>
        </p>
      )}
    </div>
  )
}

function renderEmail(controller: FormController) {
  const error = controller.form.formState.errors.email
  return (
    <div className="space-y-1.5 text-left">
      <Label htmlFor="email" className={`text-xs font-semibold ${error ? 'text-destructive' : 'text-foreground'}`}>Địa chỉ Gmail</Label>
      <div className="relative">
        <Mail aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          id="email"
          type="email"
          placeholder="Ví dụ: an.nguyen@gmail.com"
          className="pl-10 h-11"
          disabled={controller.busy}
          autoComplete="email"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'signup-email-error' : 'signup-email-help'}
          {...controller.form.register('email')}
        />
      </div>
      {error ? (
        <p id="signup-email-error" role="alert" className="text-xs text-destructive font-medium mt-1">
          {error.message}
        </p>
      ) : (
        <p id="signup-email-help" className="text-[11px] text-muted-foreground flex items-center gap-1 mt-1">
          <Info aria-hidden="true" className="h-3 w-3 text-primary shrink-0" />
          <span>Sau khi bấm đăng ký, hệ thống sẽ gửi mã xác nhận 6 ký tự về Gmail này.</span>
        </p>
      )}
    </div>
  )
}

function renderUsername(controller: FormController) {
  const error = controller.form.formState.errors.username
  return (
    <div className="space-y-1.5 text-left">
      <Label htmlFor="username" className={`text-xs font-semibold ${error ? 'text-destructive' : 'text-foreground'}`}>Tên đăng nhập</Label>
      <div className="relative">
        <User aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          id="username"
          type="text"
          maxLength={50}
          placeholder="Ví dụ: annguyen"
          className="pl-10 h-11"
          disabled={controller.busy}
          autoComplete="username"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'signup-username-error' : undefined}
          {...controller.form.register('username')}
        />
      </div>
      {error && (
        <p id="signup-username-error" role="alert" className="text-xs text-destructive font-medium mt-1">
          {error.message}
        </p>
      )}
    </div>
  )
}

function renderPassword(controller: FormController, name: 'password' | 'confirmPassword') {
  const confirmation = name === 'confirmPassword'
  const visible = confirmation ? controller.showConfirmPassword : controller.showPassword
  const setVisible = confirmation ? controller.setShowConfirmPassword : controller.setShowPassword
  const error = controller.form.formState.errors[name]
  return (
    <div className="space-y-1.5 text-left">
      <Label htmlFor={name} className={`text-xs font-semibold ${error ? 'text-destructive' : 'text-foreground'}`}>
        {confirmation ? 'Nhập lại mật khẩu' : 'Mật khẩu'}
      </Label>
      <div className="relative">
        <Lock aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          id={name}
          type={visible ? 'text' : 'password'}
          placeholder={confirmation ? 'Nhập lại mật khẩu vừa đặt' : 'Nhập ít nhất 6 ký tự bảo mật'}
          className="pl-10 pr-10 h-11"
          disabled={controller.busy}
          autoComplete="new-password"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `signup-${name}-error` : undefined}
          {...controller.form.register(name)}
        />
        <button
          type="button"
          disabled={controller.busy}
          aria-label={confirmation ? 'Ẩn hoặc hiện xác nhận mật khẩu' : 'Ẩn hoặc hiện mật khẩu'}
          onClick={() => setVisible(current => !current)}
          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors p-0.5"
        >
          {visible ? <EyeOff aria-hidden="true" className="h-4 w-4" /> : <Eye aria-hidden="true" className="h-4 w-4" />}
        </button>
      </div>
      {error && (
        <p id={`signup-${name}-error`} role="alert" className="text-xs text-destructive font-medium mt-1">
          {error.message}
        </p>
      )}
      {!confirmation && renderStrength(controller.password)}
    </div>
  )
}

function renderTerms(controller: FormController) {
  const error = controller.form.formState.errors.terms
  return (
    <div className="pt-1 text-left">
      <label className="flex items-start gap-2.5 cursor-pointer select-none">
        <input
          type="checkbox"
          disabled={controller.busy}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'signup-terms-error' : undefined}
          className="mt-1 h-4 w-4 rounded border-border text-primary focus:ring-primary accent-primary"
          {...controller.form.register('terms')}
        />
        <span className="text-xs text-muted-foreground leading-relaxed">
          Tôi đồng ý với{' '}<span className="text-primary font-semibold hover:underline">Điều khoản sử dụng</span>
          {' '}và{' '}<span className="text-primary font-semibold hover:underline">Chính sách bảo mật</span> của FinVault.
        </span>
      </label>
      {error && (
        <p id="signup-terms-error" role="alert" className="text-xs text-destructive font-medium mt-1">
          {error.message}
        </p>
      )}
    </div>
  )
}

export function SignUpForm({ onRegistered }: SignUpFormProps) {
  const controller = useSignUpForm(onRegistered)

  if (controller.pendingDto) {
    return (
      <form
        key="signup-verify-step"
        onSubmit={(e) => { void controller.submitVerifyCode(e) }}
        aria-label="Xác nhận email đăng ký"
        className="space-y-4 py-1"
      >
        <div className="space-y-2 text-center">
          <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
            <MailCheck aria-hidden="true" className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-bold text-foreground">Nhập mã xác nhận từ Gmail</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Chúng tôi đã gửi mã xác nhận 6 ký tự tới{' '}
            <span className="font-semibold text-foreground">{controller.pendingDto.email}</span>.
          </p>
        </div>

        <div className="space-y-1.5 text-left">
          <Label
            htmlFor="signup-verify-code"
            className={`text-xs font-semibold ${controller.verifyError ? 'text-destructive' : 'text-foreground'}`}
          >
            Mã xác nhận email (6 ký tự chữ &amp; số)
          </Label>
          <div className="relative">
            <KeyRound aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              id="signup-verify-code"
              type="text"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="Ví dụ: A7K9M2"
              className="pl-10 h-11 font-mono uppercase tracking-[0.25em]"
              disabled={controller.verifyingCode || controller.busy}
              aria-invalid={Boolean(controller.verifyError)}
              aria-describedby={controller.verifyError ? 'signup-verify-code-error' : undefined}
              value={controller.verifyCode}
              onChange={(e) => {
                controller.setVerifyCode(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6))
                if (controller.verifyError) controller.setVerifyError('')
              }}
            />
          </div>
          {controller.verifyError && (
            <p id="signup-verify-code-error" role="alert" className="text-xs text-destructive font-medium mt-1">
              {controller.verifyError}
            </p>
          )}
        </div>

        <Button
          type="submit"
          size="lg"
          loading={controller.verifyingCode}
          disabled={controller.busy}
          className="w-full font-semibold shadow-md shadow-primary/20"
        >
          <span>Xác nhận &amp; Tạo tài khoản</span>
          <ArrowRight aria-hidden="true" className="ml-2 h-4 w-4" />
        </Button>

        <div className="flex flex-col gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            disabled={controller.busy || controller.verifyingCode || controller.cooldownSeconds > 0}
            onClick={() => { void controller.resend() }}
            className="w-full"
          >
            <RefreshCw aria-hidden="true" className="mr-2 h-4 w-4" />
            {controller.busy
              ? 'Đang gửi lại…'
              : controller.cooldownSeconds > 0
                ? `Gửi lại mã sau (${controller.cooldownSeconds}s)`
                : 'Gửi lại mã xác nhận'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={controller.busy || controller.verifyingCode}
            onClick={() => {
              controller.setPendingDto(null)
              controller.setVerifyCode('')
              controller.setVerifyError('')
            }}
            className="w-full text-xs text-muted-foreground"
          >
            <ArrowLeft aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
            Quay lại chỉnh sửa thông tin
          </Button>
        </div>
      </form>
    )
  }

  return (
    <form
      key="signup-info-step"
      onSubmit={event => { void controller.form.handleSubmit(controller.submit)(event) }}
      aria-label="Đăng ký tài khoản"
      aria-busy={controller.busy}
      className="space-y-4"
    >
      {renderNameFields(controller)}
      {renderPhone(controller)}
      {renderEmail(controller)}
      {renderUsername(controller)}
      {renderPassword(controller, 'password')}
      {renderPassword(controller, 'confirmPassword')}
      {renderTerms(controller)}
      <Button type="submit" size="lg" className="w-full mt-2 font-semibold shadow-md shadow-primary/20" loading={controller.busy}>
        <span>Tạo tài khoản ví</span><ArrowRight aria-hidden="true" className="ml-2 h-4 w-4" />
      </Button>
    </form>
  )
}
