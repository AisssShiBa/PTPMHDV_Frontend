import { useEffect, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { input, output } from 'zod'
import { ArrowRight, CheckCircle2, Eye, EyeOff, Info, KeyRound, Lock, Mail, Phone, User } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { errorMessage, isApiAxiosError } from '@/lib/apiResponse'
import { useSendSignUpCode, useSignUp } from '../api/auth.queries'
import { GMAIL_REGEX, registerSchema, toRegisterDto } from '../schemas/auth.schema'

interface SignUpFormProps {
  onRegistered: (username: string) => void
}

function useSignUpForm(onRegistered: SignUpFormProps['onRegistered']) {
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [sentEmail, setSentEmail] = useState<string | null>(null)
  const [cooldownSeconds, setCooldownSeconds] = useState(0)
  const submitting = useRef(false)
  const sendingCode = useRef(false)
  const mutation = useSignUp()
  const sendCodeMutation = useSendSignUpCode()
  const form = useForm<input<typeof registerSchema>, unknown, output<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      lastName: '',
      firstName: '',
      phone: '',
      email: '',
      emailCode: '',
      username: '',
      password: '',
      confirmPassword: '',
      terms: true
    }
  })
  const password = useWatch({ control: form.control, name: 'password' }) || ''
  const email = useWatch({ control: form.control, name: 'email' }) || ''

  useEffect(() => {
    if (cooldownSeconds <= 0) return
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldownSeconds])

  const normalizedEmail = email.trim().toLowerCase()
  const isEmailValid = GMAIL_REGEX.test(normalizedEmail)
  const isCodeSentForCurrentEmail = sentEmail !== null && sentEmail === normalizedEmail

  const handleSendEmailCode = async () => {
    if (sendingCode.current || sendCodeMutation.isPending || cooldownSeconds > 0) return
    const valid = await form.trigger('email')
    if (!valid || !isEmailValid) return

    sendingCode.current = true
    try {
      await sendCodeMutation.mutateAsync({ email: normalizedEmail })
      setSentEmail(normalizedEmail)
      setCooldownSeconds(60)
      toast.success('Đã gửi mã xác thực 6 ký tự tới Gmail của bạn!')
    } catch (error: unknown) {
      toast.error(errorMessage(isApiAxiosError(error) ? error : undefined))
    } finally {
      sendingCode.current = false
    }
  }

  const submit = async (data: output<typeof registerSchema>) => {
    // React may not render pending before a second submit event arrives.
    if (submitting.current) return
    submitting.current = true
    try {
      const dto = toRegisterDto(data)
      await mutation.mutateAsync(dto)
      toast.success('Đăng ký tài khoản FinVault thành công!')
      onRegistered(dto.username)
    } catch (error: unknown) {
      toast.error(errorMessage(isApiAxiosError(error) ? error : undefined))
    } finally {
      submitting.current = false
      mutation.reset() // Release credentials from the completed mutation.
    }
  }
  return {
    form,
    password,
    email: normalizedEmail,
    isEmailValid,
    isCodeSentForCurrentEmail,
    cooldownSeconds,
    sendingEmailCode: sendCodeMutation.isPending,
    handleSendEmailCode,
    submit,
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
        <Label htmlFor="lastName" className="text-xs font-semibold text-foreground">Họ và tên đệm</Label>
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
        <Label htmlFor="firstName" className="text-xs font-semibold text-foreground">Tên</Label>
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
      <Label htmlFor="phone" className="text-xs font-semibold text-foreground">Số điện thoại</Label>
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
  const codeError = controller.form.formState.errors.emailCode
  const emailCodeReg = controller.form.register('emailCode')
  return (
    <div className="space-y-3 text-left">
      <div className="space-y-1.5">
        <Label htmlFor="email" className="text-xs font-semibold text-foreground">Địa chỉ Gmail</Label>
        <div className="flex gap-2">
          <div className="relative flex-1">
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
          <Button
            type="button"
            variant="outline"
            className="h-11 shrink-0 px-3.5 text-xs font-semibold"
            disabled={
              controller.busy ||
              controller.sendingEmailCode ||
              !controller.isEmailValid ||
              controller.cooldownSeconds > 0
            }
            onClick={() => { void controller.handleSendEmailCode() }}
          >
            {controller.sendingEmailCode
              ? 'Đang gửi…'
              : controller.cooldownSeconds > 0
                ? `Gửi lại (${controller.cooldownSeconds}s)`
                : controller.isCodeSentForCurrentEmail
                  ? 'Gửi lại mã'
                  : 'Gửi mã'}
          </Button>
        </div>
        {error ? (
          <p id="signup-email-error" role="alert" className="text-xs text-destructive font-medium mt-1">
            {error.message}
          </p>
        ) : controller.isCodeSentForCurrentEmail ? (
          <p id="signup-email-help" className="text-[11px] text-emerald-600 flex items-center gap-1 mt-1 font-medium">
            <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            <span>Đã gửi mã xác thực 6 ký tự tới {controller.email}. Vui lòng kiểm tra hộp thư.</span>
          </p>
        ) : (
          <p id="signup-email-help" className="text-[11px] text-muted-foreground flex items-center gap-1 mt-1">
            <Info aria-hidden="true" className="h-3 w-3 text-primary shrink-0" />
            <span>Chỉ chấp nhận @gmail.com. Bấm &quot;Gửi mã&quot; để nhận mã xác thực email.</span>
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="emailCode" className="text-xs font-semibold text-foreground">
          Mã xác thực email (6 ký tự chữ &amp; số)
        </Label>
        <div className="relative">
          <KeyRound aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            id="emailCode"
            type="text"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="Ví dụ: A7K9M2"
            className="pl-10 h-11 font-mono uppercase tracking-[0.25em]"
            disabled={controller.busy}
            aria-invalid={Boolean(codeError)}
            aria-describedby={codeError ? 'signup-emailCode-error' : undefined}
            {...emailCodeReg}
            onChange={(event) => {
              event.target.value = event.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6)
              void emailCodeReg.onChange(event)
            }}
          />
        </div>
        {codeError && (
          <p id="signup-emailCode-error" role="alert" className="text-xs text-destructive font-medium mt-1">
            {codeError.message}
          </p>
        )}
      </div>
    </div>
  )
}

function renderUsername(controller: FormController) {
  const error = controller.form.formState.errors.username
  return (
    <div className="space-y-1.5 text-left">
      <Label htmlFor="username" className="text-xs font-semibold text-foreground">Tên đăng nhập</Label>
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
      <Label htmlFor={name} className="text-xs font-semibold text-foreground">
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
  return (
    <form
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
