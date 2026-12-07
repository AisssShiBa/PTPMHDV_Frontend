import { useQuery } from '@tanstack/react-query'
import { RefreshCw, Store, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { merchantQueries } from '../api/merchant.queries'

function formatVndString(raw: string): string {
  const trimmed = raw.trim()
  const negative = trimmed.startsWith('-')
  const unsigned = negative ? trimmed.slice(1) : trimmed
  const [integerPart = '0'] = unsigned.split('.')
  const normalized = integerPart.replace(/^0+(?=\d)/, '') || '0'
  const grouped = normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${negative ? '-' : ''}${grouped} ₫`
}

function resolveWalletStatus(provisioned: boolean, status: string): {
  label: string
  tone: string
} {
  if (!provisioned || status === 'UNPROVISIONED') {
    return {
      label: 'Chưa phát sinh giao dịch',
      tone: 'bg-amber-500/15 text-amber-200 border-amber-300/30',
    }
  }
  if (status === 'ACTIVE') {
    return {
      label: 'Đang hoạt động',
      tone: 'bg-emerald-400/20 text-emerald-100 border-emerald-200/30',
    }
  }
  if (status === 'LOCKED' || status === 'FROZEN') {
    return {
      label: 'Đang bị khóa',
      tone: 'bg-red-500/20 text-red-100 border-red-200/30',
    }
  }
  return {
    label: status,
    tone: 'bg-white/15 text-white border-white/25',
  }
}

export function MerchantWalletCard({
  owner,
  merchantId,
  businessName,
}: {
  owner: string
  merchantId: string
  businessName: string
}) {
  const query = useQuery(merchantQueries.wallet(owner, merchantId))

  if (query.isPending) {
    return (
      <section className="rounded-2xl border border-border bg-card p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-4 w-36 animate-pulse rounded bg-muted" />
            <div className="h-8 w-48 animate-pulse rounded bg-muted" />
          </div>
          <div className="h-9 w-24 animate-pulse rounded bg-muted" />
        </div>
      </section>
    )
  }

  if (query.isError) {
    return (
      <section className="rounded-2xl border border-destructive/40 bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-destructive">
              Không thể tải số dư ví cửa hàng
            </h2>
            <p className="text-sm text-muted-foreground">
              Hệ thống ví đang tạm gián đoạn. Vui lòng thử lại sau ít giây.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
          >
            <RefreshCw className={query.isFetching ? 'mr-2 h-4 w-4 animate-spin' : 'mr-2 h-4 w-4'} />
            Thử lại
          </Button>
        </div>
      </section>
    )
  }

  const wallet = query.data
  const statusMeta = resolveWalletStatus(wallet.provisioned, wallet.status)

  return (
    <section
      aria-label="Ví cửa hàng Merchant"
      className="rounded-2xl bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-900 p-6 text-white shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm text-emerald-100/90">
            <Store className="h-4 w-4" />
            <span>Ví doanh nghiệp (MERCHANT) · {businessName}</span>
          </div>
          <p className="text-xs text-emerald-200/80">
            Mã ví cửa hàng: <span className="font-mono">{merchantId}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${statusMeta.tone}`}
          >
            {statusMeta.label}
          </span>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="bg-white/15 text-white hover:bg-white/25"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
          >
            <RefreshCw className={query.isFetching ? 'mr-1.5 h-3.5 w-3.5 animate-spin' : 'mr-1.5 h-3.5 w-3.5'} />
            Làm mới
          </Button>
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl bg-white/10 p-4">
          <div className="flex items-center gap-1.5 text-xs text-emerald-100/80">
            <Wallet className="h-3.5 w-3.5" />
            <span>Số dư khả dụng</span>
          </div>
          <p className="mt-1 text-2xl font-bold tracking-tight">
            {formatVndString(wallet.availableBalance)}
          </p>
        </div>

        <div className="rounded-xl bg-white/10 p-4">
          <div className="text-xs text-emerald-100/80">Tiền đang giữ</div>
          <p className="mt-1 text-xl font-semibold">
            {formatVndString(wallet.heldBalance)}
          </p>
        </div>

        <div className="rounded-xl bg-white/10 p-4">
          <div className="text-xs text-emerald-100/80">Tổng số dư ví cửa hàng</div>
          <p className="mt-1 text-xl font-semibold">
            {formatVndString(wallet.balance)}
          </p>
        </div>
      </div>

      {!wallet.provisioned && (
        <p className="mt-3 text-xs text-emerald-100/80">
          Ví cửa hàng sẽ tự động được kích hoạt ngay khi có giao dịch thanh toán QR đầu tiên từ khách hàng.
        </p>
      )}
    </section>
  )
}
