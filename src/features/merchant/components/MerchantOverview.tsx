import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, QrCode, ShieldCheck, Store, Wallet } from 'lucide-react'
import { QueryBoundary } from '@/components/common/QueryBoundary'
import { useAuthStore } from '@/features/auth'
import { useMyMerchant } from '../api/merchant.queries'
import { MerchantTools } from './MerchantTools'
import { MerchantRegisterForm } from './MerchantRegisterForm'
import { MerchantStatusCard } from './MerchantStatusCard'

const ONBOARDING_BENEFITS = [
  {
    icon: QrCode,
    title: 'QR điểm bán tại quầy',
    description: 'Tạo mã QR cố định theo từng chi nhánh để khách hàng FinVault quét và thanh toán tức thì.',
  },
  {
    icon: Wallet,
    title: 'Ví doanh nghiệp tách biệt',
    description: 'Theo dõi doanh thu cửa hàng riêng biệt với ví cá nhân và đối soát minh bạch.',
  },
  {
    icon: ArrowUpRight,
    title: 'Rút tiền nhanh 24/7',
    description: 'Rút doanh thu từ ví cửa hàng về ví cá nhân FinVault tức thì (0đ phí) hoặc về tài khoản ngân hàng.',
  },
] as const

export function MerchantOverview({
  registration = false,
}: {
  registration?: boolean
}) {
  const owner = useAuthStore((state) => state.user?.id)
  return (
    <MerchantOverviewSession
      key={owner}
      owner={owner ?? ''}
      registration={registration}
    />
  )
}

function MerchantOverviewSession({
  owner,
  registration,
}: {
  owner: string
  registration: boolean
}) {
  const query = useMyMerchant()
  const reload = () => {
    void query.refetch()
  }

  const empty = registration ? (
    <section className="rounded-2xl border border-border bg-card p-6 shadow-xs">
      <h2 className="mb-5 text-xl font-bold">Thông tin đăng ký</h2>
      <MerchantRegisterForm
        authUserId={owner}
        onRegistered={() => {
          void query.refetch()
        }}
        onCheck={reload}
      />
    </section>
  ) : (
    <section className="space-y-6 rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-xs">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between border-b border-border/60 pb-6">
        <div className="space-y-2 max-w-xl">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            <Store className="h-3.5 w-3.5" />
            <span>FinVault for Business</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-foreground">
            Bạn chưa đăng ký đối tác
          </h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Đăng ký để gửi hồ sơ xét duyệt đối tác FinVault, mở ví doanh nghiệp và nhận thanh toán bằng mã QR tại cửa hàng.
          </p>
        </div>

        <Link
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 transition-colors"
          to="/merchant/register"
        >
          <span>Đăng ký đối tác</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {ONBOARDING_BENEFITS.map((item) => {
          const Icon = item.icon
          return (
            <div
              key={item.title}
              className="rounded-xl border border-border/70 bg-muted/30 p-4 space-y-2"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{item.description}</p>
            </div>
          )
        })}
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-border/60 bg-background p-3.5 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <span>
          Quy trình kích hoạt: <strong>1. Gửi hồ sơ thương hiệu</strong> →{' '}
          <strong>2. Quản trị viên phê duyệt</strong> →{' '}
          <strong>3. Tạo điểm bán &amp; in mã QR thanh toán</strong>.
        </span>
      </div>
    </section>
  )

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      <header className="space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
          <Store className="h-4 w-4" />
          <span>Hệ sinh thái đối tác chấp nhận thanh toán</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
          {registration ? 'Đăng ký đối tác' : 'Cổng đối tác'}
        </h1>
        <p className="text-sm text-muted-foreground">
          Quản lý hồ sơ và trạng thái xét duyệt đối tác của tài khoản hiện tại.
        </p>
      </header>
      <QueryBoundary
        query={query}
        isEmpty={(value) => value === null}
        emptyFallback={empty}
      >
        {(merchant) =>
          merchant && (
            <div className="space-y-6">
              <MerchantStatusCard merchant={merchant} onReload={reload} />
              <MerchantTools
                key={[owner, merchant.id, merchant.status].join(':')}
                owner={owner}
                merchant={merchant}
              />
            </div>
          )
        }
      </QueryBoundary>
      <nav className="flex gap-4 text-sm font-medium text-muted-foreground">
        <Link className="hover:text-foreground transition-colors" to="/app">
          ← Về ví cá nhân
        </Link>
        {registration && (
          <Link className="hover:text-foreground transition-colors" to="/merchant">
            Về cổng đối tác
          </Link>
        )}
      </nav>
    </div>
  )
}
