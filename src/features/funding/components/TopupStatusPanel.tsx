import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  History,
  Loader2,
  ReceiptText,
  RefreshCw,
  Wallet,
  XCircle,
} from 'lucide-react'
import { useWalletBalance } from '@/features/wallet'
import { QueryBoundary } from '@/components/common/QueryBoundary'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/apiResponse'
import { formatVndExact } from '@/lib/format'
import { useTopupReturn } from '../hooks/useTopupReturn'
import { topupLabels } from './topupLabels'

export function TopupStatusPanel() {
  const [params] = useSearchParams()
  const [copied, setCopied] = useState(false)
  const { id, history, status, mismatch, resolving } = useTopupReturn(params)
  const data = mismatch ? undefined : status.data
  const success = data?.status === 'APPROVED' && !status.isError
  const failed = Boolean(
    data && ['FAILED', 'REJECTED', 'EXPIRED'].includes(data.status),
  )

  const bankCode = params.get('vnp_BankCode')
  const cardType = params.get('vnp_CardType')
  const bankLabel = [bankCode, cardType].filter(Boolean).join(' • ')

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }

  const badgeClass = success
    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
    : failed
      ? 'border-rose-200 bg-rose-50 text-rose-700'
      : 'border-amber-200 bg-amber-50 text-amber-700'

  const headerAccentClass = success
    ? 'from-emerald-50/90 via-card to-card'
    : failed
      ? 'from-rose-50/90 via-card to-card'
      : 'from-amber-50/90 via-card to-card'

  return (
    <section className="mx-auto max-w-xl overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      {/* Status Hero */}
      <div
        className={`bg-gradient-to-b ${headerAccentClass} px-6 pt-8 pb-6 text-center`}
      >
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full ring-8 ring-white/80">
          {success ? (
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
            </div>
          ) : failed ? (
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 text-rose-600">
              <XCircle className="h-9 w-9" aria-hidden="true" />
            </div>
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              {resolving ? (
                <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
              ) : (
                <Clock className="h-8 w-8" aria-hidden="true" />
              )}
            </div>
          )}
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {success
            ? 'Nạp tiền thành công'
            : failed
              ? 'Giao dịch không thành công'
              : 'Chưa xác nhận kết quả'}
        </h1>

        {success && data && (
          <p className="mt-2 text-3xl font-extrabold tracking-tight text-emerald-700 tabular-nums">
            +{formatVndExact(data.amount)} ₫
          </p>
        )}

        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
          {resolving
            ? 'Đang đối chiếu mã giao dịch với lịch sử của bạn…'
            : mismatch
              ? 'Mã trả về không khớp lệnh nạp. Vui lòng kiểm tra lịch sử.'
              : !id
                ? 'Chưa xác định được lệnh nạp. Vui lòng kiểm tra lịch sử giao dịch.'
                : status.isError
                  ? 'Chưa đọc được trạng thái. Chưa thể xác nhận tiền đã vào ví.'
                  : success
                    ? 'Backend đã xác nhận nạp tiền thành công.'
                    : 'Trạng thái chỉ được xác nhận từ máy chủ. Hết thời gian chờ không có nghĩa giao dịch thất bại.'}
        </p>
      </div>

      {/* Body */}
      <div className="space-y-5 px-6 pb-7">
        {(status.isError || history.isError) && (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            {errorMessage(status.error ?? history.error)}
          </p>
        )}

        {/* Receipt Details */}
        {data && (
          <div className="rounded-xl border border-border/80 bg-muted/30 px-4 py-1">
            <dl className="divide-y divide-border/70 text-sm">
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-muted-foreground">Mã lệnh</dt>
                <dd className="flex items-center gap-1.5 font-mono font-semibold text-foreground break-all">
                  <span>{data.code}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode(data.code)}
                    aria-label="Sao chép mã lệnh"
                    title="Sao chép mã lệnh"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </dd>
              </div>

              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-muted-foreground">Số tiền</dt>
                <dd className="font-semibold text-foreground tabular-nums">
                  {formatVndExact(data.amount)} ₫
                </dd>
              </div>

              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-muted-foreground">Trạng thái máy chủ</dt>
                <dd>
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}
                  >
                    {topupLabels[data.status]}
                  </span>
                </dd>
              </div>

              {bankLabel && (
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-muted-foreground">Kênh thanh toán</dt>
                  <dd className="font-medium text-foreground">
                    VNPAY ({bankLabel})
                  </dd>
                </div>
              )}
            </dl>
          </div>
        )}

        {/* Live Wallet Balance Banner */}
        {success && (
          <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                <Wallet className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="text-left">
                <h2 className="text-xs font-medium text-emerald-800/80">
                  Số dư khả dụng từ máy chủ
                </h2>
                <WalletReceipt />
              </div>
            </div>
            {id && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={status.isFetching}
                onClick={() => {
                  void status.refetch()
                }}
                className="shrink-0 text-emerald-800 hover:bg-emerald-100/80 hover:text-emerald-900"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${status.isFetching ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Kiểm tra lại
              </Button>
            )}
          </div>
        )}

        {/* Refresh Actions when not yet approved */}
        {!success && id && (
          <div className="flex justify-center">
            <Button
              type="button"
              variant={failed ? 'outline' : 'default'}
              disabled={status.isFetching}
              onClick={() => {
                void status.refetch()
              }}
              className="w-full sm:w-auto"
            >
              <RefreshCw
                className={`h-4 w-4 ${status.isFetching ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Kiểm tra lại
            </Button>
          </div>
        )}

        {!id && params.has('vnp_TxnRef') && (
          <div className="flex justify-center">
            <Button
              type="button"
              variant="outline"
              disabled={history.isFetching}
              onClick={() => {
                void history.refetch()
              }}
              className="w-full sm:w-auto"
            >
              <RefreshCw
                className={`h-4 w-4 ${history.isFetching ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Đối chiếu lại lịch sử
            </Button>
          </div>
        )}

        {/* Navigation Footer */}
        <nav
          aria-label="Điều hướng sau nạp tiền"
          className="grid grid-cols-1 gap-2.5 border-t border-border/70 pt-5 sm:grid-cols-2"
        >
          <Button asChild className="sm:col-span-2 h-11 font-semibold">
            <Link to="/app">
              <Wallet className="h-4 w-4" aria-hidden="true" />
              Về ví
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-10">
            <Link to="/app/topup">
              <ReceiptText className="h-4 w-4" aria-hidden="true" />
              Xem lịch sử nạp tiền
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-10">
            <Link to="/app/transactions">
              <History className="h-4 w-4" aria-hidden="true" />
              Xem lịch sử giao dịch
            </Link>
          </Button>
        </nav>
      </div>
    </section>
  )
}

function WalletReceipt() {
  const wallet = useWalletBalance()
  return (
    <QueryBoundary query={wallet}>
      {(balance) => (
        <p className="text-lg font-bold tracking-tight text-emerald-800 tabular-nums">
          {formatVndExact(balance.availableBalance)} ₫
        </p>
      )}
    </QueryBoundary>
  )
}
