import { Mail } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface VerifyEmailPanelProps {
  token: string | null
  onGoSignIn: (username?: string) => void
  onGoSignUp: () => void
}

export function VerifyEmailPanel({ onGoSignIn, onGoSignUp }: VerifyEmailPanelProps) {
  return (
    <div className="space-y-5 py-2 text-center">
      <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary border border-primary/20">
        <Mail aria-hidden="true" className="h-7 w-7" />
      </div>
      <div className="space-y-1.5">
        <h2 className="text-lg font-bold text-foreground">Xác nhận đăng ký bằng mã 6 ký tự</h2>
        <p className="text-sm text-muted-foreground">
          Vui lòng nhập mã xác nhận 6 ký tự gửi về Gmail trực tiếp trên trang Đăng ký để hoàn tất tạo tài khoản.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Button type="button" size="lg" className="w-full font-semibold" onClick={onGoSignUp}>
          Đến trang đăng ký
        </Button>
        <Button type="button" variant="outline" className="w-full" onClick={() => onGoSignIn()}>
          Về trang đăng nhập
        </Button>
      </div>
    </div>
  )
}

export default VerifyEmailPanel
