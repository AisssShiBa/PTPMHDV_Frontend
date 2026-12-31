import { useState } from 'react'
import { Check, CheckCircle2, Clock, Copy, Printer, RefreshCw, RotateCcw, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import type { useCashOutStatus } from '../api/funding.queries'
import { QueryBoundary } from '@/components/common/QueryBoundary'
import { Button } from '@/components/ui/button'
import { useWalletBalance } from '@/features/wallet'
import { FundingError } from '../api/funding.errors'
import { VIETNAM_BANKS } from '../constants/banks'
import { errorMessage } from '@/lib/apiResponse'
import { formatDateTime, formatVndExact } from '@/lib/format'
import type { CashOutRecord, CashOutStatus } from '../types/funding.types'

const labels: Record<CashOutStatus, string> = {
  REQUESTED: 'Lệnh đã tạo, chưa xác nhận rút tiền',
  HOLDING: 'Đang xử lý giữ tiền',
  PAYOUT_PENDING: 'Ngân hàng đang đối soát, chưa rõ kết quả',
  SUCCEEDED: 'Rút tiền thành công',
  FAILED: 'Lệnh rút không thành công',
}

const statusMeta: Record<
  CashOutStatus,
  {
    bar: string
    border: string
    circle: string
    subtitle: string
    Icon: typeof Clock
  }
> = {
  REQUESTED: {
    bar: 'bg-amber-500',
    border: 'border-amber-500/30',
    circle: 'bg-amber-500/15 text-amber-600',
    subtitle: 'Vui lòng kiểm tra thông tin và xác nhận bằng mã PIN bên dưới.',
    Icon: Clock,
  },
  HOLDING: {
    bar: 'bg-sky-500',
    border: 'border-sky-500/30',
    circle: 'bg-sky-500/15 text-sky-600',
    subtitle: 'Hệ thống đang tạm giữ số dư để gửi lệnh chi trả.',
    Icon: Clock,
  },
  PAYOUT_PENDING: {
    bar: 'bg-amber-500',
    border: 'border-amber-500/30',
    circle: 'bg-amber-500/15 text-amber-600',
    subtitle: 'Ngân hàng đang đối soát lệnh rút của bạn.',
    Icon: Clock,
  },
  SUCCEEDED: {
    bar: 'bg-emerald-500',
    border: 'border-emerald-500/30',
    circle: 'bg-emerald-500/15 text-emerald-600',
    subtitle: 'Lệnh rút tiền về tài khoản ngân hàng đã hoàn tất.',
    Icon: CheckCircle2,
  },
  FAILED: {
    bar: 'bg-destructive',
    border: 'border-destructive/30',
    circle: 'bg-destructive/15 text-destructive',
    subtitle: 'Giao dịch không thể hoàn tất. Kiểm tra số dư khả dụng của bạn.',
    Icon: XCircle,
  },
}

function formatDestination(raw?: string | null): string | null {
  if (!raw) return null
  const [binOrBank, account] = raw.split('|')
  if (binOrBank && account) {
    const bank = VIETNAM_BANKS.find((b) => b.bin === binOrBank.trim())
    return bank ? `${bank.shortName} · ${account.trim()}` : `${binOrBank.trim()} · ${account.trim()}`
  }
  return raw.replace('|', ' · ')
}

export function CashOutStatusPanel({
  query,
}: {
  query: ReturnType<typeof useCashOutStatus>
}) {
  const order = query.data
  const meta = order ? statusMeta[order.status] : statusMeta.REQUESTED

  return (
    <section
      className={`overflow-hidden rounded-2xl border bg-card shadow-md ${meta.border}`}
    >
      <div className={`h-2 w-full ${meta.bar}`} />
      <div className="space-y-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
            Trạng thái lệnh rút
          </h2>
          <ButtonRead
            pending={query.isFetching}
            read={() => {
              void query.refetch()
            }}
          />
        </div>

        <QueryBoundary
          query={query}
          emptyFallback={<p className="text-sm text-muted-foreground">Chưa có trạng thái lệnh rút.</p>}
        >
          {(data) => <CashOutReceipt order={data} />}
        </QueryBoundary>

        <p className="rounded-xl border border-border/60 bg-muted/25 px-3.5 py-2.5 text-center text-xs text-muted-foreground">
          Hết thời gian chờ không có nghĩa thất bại hoặc đã hoàn tiền. Đóng màn
          hình không hủy lệnh trên máy chủ.
        </p>
      </div>
    </section>
  )
}

function ButtonRead({ pending, read }: { pending: boolean; read: () => void }) {
  return (
    <Button type="button" size="sm" variant="outline" disabled={pending} onClick={read}>
      <RefreshCw aria-hidden="true" className={pending ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
      <span>Kiểm tra lại trạng thái</span>
    </Button>
  )
}

function CashOutReceipt({ order }: { order: CashOutRecord }) {
  const [copied, setCopied] = useState(false)
  const meta = statusMeta[order.status]
  const StatusIcon = meta.Icon
  const destLabel = formatDestination(order.destination)

  const handleCopyId = () => {
    void navigator.clipboard?.writeText(order.id)
    setCopied(true)
    toast.success('Đã sao chép mã lệnh rút')
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="space-y-5 text-center">
      <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full shadow-inner ${meta.circle}`}>
        <StatusIcon aria-hidden="true" className="h-9 w-9" />
      </div>

      <div>
        <h3 role="status" className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
          {labels[order.status]}
        </h3>
        <p className="mt-1 text-xs sm:text-sm text-muted-foreground">{meta.subtitle}</p>
      </div>

      <div className="rounded-2xl border border-border bg-muted/40 px-4 py-3 text-center">
        <span className="block text-xs text-muted-foreground">Số tiền rút</span>
        <span className="mt-0.5 block text-3xl font-extrabold text-primary">
          {formatVndExact(order.amount)} ₫
        </span>
      </div>

      <dl className="space-y-3 rounded-xl border border-border bg-background p-4 text-left text-xs sm:text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <dt className="text-muted-foreground">Mã lệnh từ máy chủ</dt>
          <dd className="flex items-center gap-1.5 break-all font-mono font-bold text-foreground">
            <span>{order.id}</span>
            <button
              type="button"
              aria-label="Sao chép mã lệnh rút"
              onClick={handleCopyId}
              className="p-1 text-primary hover:text-primary/80 transition-colors cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </dd>
        </div>

        <div className="flex items-center justify-between border-t border-border/60 pt-2.5">
          <dt className="text-muted-foreground">Số tiền</dt>
          <dd className="font-semibold text-foreground">{formatVndExact(order.amount)} ₫</dd>
        </div>

        {destLabel && (
          <div className="flex items-center justify-between border-t border-border/60 pt-2.5">
            <dt className="text-muted-foreground">Tài khoản nhận</dt>
            <dd className="font-semibold text-foreground">{destLabel}</dd>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-border/60 pt-2.5">
          <dt className="text-muted-foreground">Thời gian tạo</dt>
          <dd className="font-medium text-foreground">{formatDateTime(order.createdAt)}</dd>
        </div>

        <div className="flex items-center justify-between border-t border-border/60 pt-2.5">
          <dt className="text-muted-foreground">Phí dịch vụ</dt>
          <dd className="font-semibold text-emerald-600">0 ₫ (Miễn phí)</dd>
        </div>
      </dl>

      {order.status === 'FAILED' && (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-left text-xs font-medium text-destructive">
          {errorMessage(
            new FundingError(order.failureReason ?? 'CASHOUT_FAILED'),
          )}
        </p>
      )}

      {order.status === 'SUCCEEDED' && <ReceiptBalance />}

      {['SUCCEEDED', 'FAILED'].includes(order.status) && (
        <div className="space-y-2.5 pt-1">
          <Button asChild size="lg" className="h-11 w-full gap-2 text-sm font-semibold shadow-sm">
            <a href="/app/withdraw">
              <RotateCcw aria-hidden="true" className="h-4 w-4" />
              <span>Mở form lệnh khác</span>
            </a>
          </Button>
          {order.status === 'SUCCEEDED' && (
            <Button
              type="button"
              variant="outline"
              onClick={() => window.print()}
              className="h-10 w-full gap-1.5 text-xs font-semibold"
            >
              <Printer aria-hidden="true" className="h-3.5 w-3.5" />
              <span>In biên lai</span>
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

function ReceiptBalance() {
  const wallet = useWalletBalance()
  return (
    <div className="flex items-center justify-between rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-xs sm:text-sm">
      <h4 className="font-medium text-muted-foreground">Số dư khả dụng từ máy chủ</h4>
      <QueryBoundary query={wallet}>
        {(balance) => (
          <p className="font-bold text-emerald-700 dark:text-emerald-300">
            {formatVndExact(balance.availableBalance)} ₫
          </p>
        )}
      </QueryBoundary>
    </div>
  )
}
