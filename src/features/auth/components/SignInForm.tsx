import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { ArrowRight, Eye, EyeOff, Lock, User as UserIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { loginSchema } from '../schemas/auth.schema'
import type { LoginInput } from '../schemas/auth.schema'
import { useAuthStore } from '../stores/useAuthStore'
import type { User } from '../types/auth.types'
import { ForgotPasswordDialog } from './ForgotPasswordDialog'

type Credentials = Pick<LoginInput, 'username' | 'password'>
interface SignInFormProps {
  initialUsername?: string
  onApproved: (user: User) => void
}

function useSignInForm(onApproved: SignInFormProps['onApproved'], initialUsername = '') {
  const [showPassword, setShowPassword] = useState(false)
  const submitting = useRef(false)
  const loading = useAuthStore(state => state.loading)
  const form = useForm<Credentials>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: initialUsername, password: '' }
  })
  const mutation = useMutation({
    mutationKey: ['auth', 'sign-in'],
    mutationFn: ({ username, password }: Credentials) => useAuthStore.getState().signIn(username, password),
    networkMode: 'always', retry: false, gcTime: 0
  })
  const busy = loading || mutation.isPending
  const submit = (data: Credentials) => {
    if (submitting.current || useAuthStore.getState().loading) return
    submitting.current = true
    mutation.mutate(data, {
      onSuccess: success => {
        const user = useAuthStore.getState().user
        if (success && user) onApproved(user)
      },
      onSettled: () => {
        submitting.current = false
        mutation.reset() // Release credential variables instead of retaining the completed mutation.
      }
    })
  }
  return { form, busy, showPassword, setShowPassword, submit }
}

type FormController = ReturnType<typeof useSignInForm>

function renderUsernameField({ form, busy }: FormController) {
  const error = form.formState.errors.username
  return (
    <div className="space-y-1.5 text-left">
      <Label htmlFor="username" className="text-xs font-semibold">Số điện thoại hoặc Tên đăng nhập</Label>
      <div className="relative">
        <UserIcon aria-hidden="true" className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id="username"
          autoComplete="username"
          placeholder="Ví dụ: 0912345678 hoặc annguyen"
          className="h-11 pl-10 text-base md:text-base"
          disabled={busy}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'signin-username-error' : undefined}
          {...form.register('username')}
        />
      </div>
      {error && <p id="signin-username-error" role="alert" className="text-xs font-medium text-destructive">{error.message}</p>}
    </div>
  )
}

function renderPasswordField(
  { form, busy, showPassword, setShowPassword }: FormController,
  canOpenForgot: boolean,
  onOpenForgot: () => void
) {
  const error = form.formState.errors.password
  return (
    <div className="space-y-1.5 text-left">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor="password" className="text-xs font-semibold">Mật khẩu</Label>
        <button
          type="button"
          disabled={busy || !canOpenForgot}
          title={canOpenForgot ? undefined : 'Vui lòng nhập số điện thoại hoặc tên đăng nhập trước'}
          onClick={onOpenForgot}
          className="text-xs font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50"
        >
          Quên mật khẩu?
        </button>
      </div>
      <div className="relative">
        <Lock aria-hidden="true" className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id="password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="current-password"
          placeholder="Nhập mật khẩu tài khoản"
          className="h-11 pl-10 pr-12 text-base md:text-base"
          disabled={busy}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'signin-password-error' : undefined}
          {...form.register('password')}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={busy}
          aria-label="Ẩn hoặc hiện mật khẩu"
          aria-pressed={showPassword}
          onClick={() => setShowPassword(!showPassword)}
          className="absolute right-0 top-0 h-11 w-11"
        >
          {showPassword ? <EyeOff aria-hidden="true" className="h-4 w-4" /> : <Eye aria-hidden="true" className="h-4 w-4" />}
        </Button>
      </div>
      {error && <p id="signin-password-error" role="alert" className="text-xs font-medium text-destructive">{error.message}</p>}
      {!canOpenForgot && !error && (
        <p className="text-[11px] text-muted-foreground">
          Nhập số điện thoại hoặc tên đăng nhập để mở Quên mật khẩu.
        </p>
      )}
    </div>
  )
}

export function SignInForm({ initialUsername, onApproved }: SignInFormProps) {
  const controller = useSignInForm(onApproved, initialUsername)
  const [forgotOpen, setForgotOpen] = useState(false)
  const usernameValue = controller.form.watch('username')
  const canOpenForgot = (usernameValue ?? '').trim().length > 0
  return (
    <>
      <form onSubmit={controller.form.handleSubmit(controller.submit)} aria-label="Đăng nhập bằng mật khẩu" aria-busy={controller.busy} className="space-y-4">
        {renderUsernameField(controller)}
        {renderPasswordField(controller, canOpenForgot, () => setForgotOpen(true))}
        <Button type="submit" size="lg" loading={controller.busy} className="mt-2 w-full font-semibold shadow-md shadow-primary/20">
          Đăng nhập<ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Button>
      </form>
      <ForgotPasswordDialog open={forgotOpen} onOpenChange={setForgotOpen} />
    </>
  )
}
