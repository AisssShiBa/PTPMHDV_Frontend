import { useNavigate, useSearchParams } from 'react-router-dom'
import { Wallet } from 'lucide-react'
import { VerifyEmailPanel } from '@/features/auth'
import { Card, CardContent } from '@/components/ui/card'

export function VerifyEmailPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')

  return (
    <div className="w-full max-w-md mx-auto space-y-6">
      <div className="text-center space-y-2">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary mb-1 border border-primary/20 shadow-sm">
          <Wallet aria-hidden="true" className="h-6 w-6" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          Xác nhận tài khoản FinVault
        </h1>
      </div>
      <Card className="shadow-lg border-border bg-card">
        <CardContent className="pt-6">
          <VerifyEmailPanel
            token={token}
            onGoSignIn={(username) => navigate('/sign-in', username ? { state: { username } } : undefined)}
            onGoSignUp={() => navigate('/sign-up')}
          />
        </CardContent>
      </Card>
    </div>
  )
}

export default VerifyEmailPage
