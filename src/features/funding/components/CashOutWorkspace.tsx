import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Building2, ShieldCheck, Wallet } from 'lucide-react'
import { z } from 'zod'
import { PinModal, useAuthStore } from '@/features/auth'
import { useWalletBalance } from '@/features/wallet'
import { QueryBoundary } from '@/components/common/QueryBoundary'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/apiResponse'
import { formatVndExact } from '@/lib/format'
import { useCashOutStatus } from '../api/funding.queries'
import { VIETNAM_BANKS } from '../constants/banks'
import { useCashOutFlow } from '../hooks/useCashOutFlow'
import { CashOutForm } from './CashOutForm'
import { CashOutStatusPanel } from './CashOutStatusPanel'
import type { CashOutInput } from '../types/funding.types'

function formatDestination(raw?: string | null): string {
  if (!raw) return 'Tài khoản ngân hàng đã chọn'
  const [binOrBank, account] = raw.split('|')
  if (binOrBank && account) {
    const bank = VIETNAM_BANKS.find((b) => b.bin === binOrBank.trim())
    return bank ? `${bank.shortName} · ${account.trim()}` : `${binOrBank.trim()} · ${account.trim()}`
  }
  return raw.replace('|', ' · ')
}

export function CashOutWorkspace() {
  const owner = useAuthStore((state) => state.user?.id)
  const [params] = useSearchParams()
  const id = params.get('cashOutId')
  return <CashOutSession key={owner} id={id} />
}

function CashOutSession({ id }: { id: string | null }) {
  const flow = useCashOutFlow()
  const wallet = useWalletBalance()
  const [, setParams] = useSearchParams()
  const [error, setError] = useState<string>()
  const [pinOpen, setPinOpen] = useState(false)
  const [intent, setIntent] = useState<CashOutInput>()
  const validId = id && z.uuid().safeParse(id).success ? id : undefined
  const orderId = id ? validId : flow.order?.id
  const status = useCashOutStatus(orderId ?? '')
  const canConfirm =
    flow.canConfirm &&
    flow.order?.id === orderId &&
    status.data?.id === orderId &&
    status.data?.status === 'REQUESTED' &&
    !status.isError
  const locked = Boolean(id || flow.order || flow.phase !== 'IDLE')
  // The owner-scoped session survives URL updates after create.
  useEffect(() => {
    if (validId)
      void flow
        .reconcile(validId)
        .catch((reason) => setError(errorMessage(reason)))
    // The recovered ID is immutable for this session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [validId])

  async function create(input: CashOutInput) {
    setIntent(input)
    setError(undefined)
    try {
      const order = await flow.create(input)
      if (order) {
        setError(undefined)
        setParams({ cashOutId: order.id }, { replace: true })
      }
    } catch (reason) {
      setError(errorMessage(reason))
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      <header className="space-y-1.5">
        <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
          <Building2 aria-hidden="true" className="h-4 w-4" />
          <span>Rút tiền về ngân hàng 24/7</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          Rút tiền về ngân hàng
        </h1>
        <p className="text-sm text-muted-foreground">
          Rút về Mock Payout Bank. Không phải dịch vụ chuyển tiền ngân hàng
          thật.
        </p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {!id && !flow.order && (
            <CashOutForm locked={locked} onSubmit={create} />
          )}
          {id && !validId && (
            <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
              Mã lệnh rút không hợp lệ. Chưa gửi yêu cầu giao dịch.
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm font-medium text-destructive"
            >
              {error}
            </p>
          )}
          {['UNKNOWN', 'ERROR'].includes(flow.phase) && !orderId && (
            <section className="space-y-3 rounded-2xl border border-border bg-card p-6 shadow-xs">
              <p className="text-sm text-foreground">
                {flow.phase === 'UNKNOWN'
                  ? 'Chưa rõ lệnh đã được tạo hay chưa. Thử lại giữ nguyên nội dung và mã yêu cầu; không tạo giao dịch mới.'
                  : 'Chưa hoàn tất yêu cầu. Thử lại cùng nội dung và mã yêu cầu.'}
              </p>
              <Button
                disabled={!intent}
                onClick={() => {
                  if (intent) void create(intent)
                }}
              >
                Thử lại cùng yêu cầu
              </Button>
              <p className="text-xs text-muted-foreground">
                Giữ màn hình này cho đến khi lấy được mã lệnh. Chưa hỗ trợ tra
                cứu yêu cầu mất mã sau reload.
              </p>
            </section>
          )}
          {orderId && <CashOutStatusPanel query={status} />}
          {canConfirm && flow.order && (
            <section className="space-y-4 rounded-2xl border border-primary/25 bg-card p-6 shadow-xs">
              <div className="flex items-center gap-2">
                <ShieldCheck aria-hidden="true" className="h-5 w-5 text-primary" />
                <h2 className="text-base font-bold text-foreground">
                  Kiểm tra lệnh trước khi xác nhận
                </h2>
              </div>
              <div className="divide-y divide-border/70 rounded-xl border border-border/80 bg-muted/25 px-4 text-sm">
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-xs text-muted-foreground">Số tiền</span>
                  <span className="text-base font-bold text-primary">
                    Số tiền: {formatVndExact(flow.order.amount)} ₫
                  </span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-xs text-muted-foreground">Tài khoản nhận</span>
                  <span className="font-semibold text-foreground">
                    Điểm nhận: {formatDestination(flow.order.destination)}
                  </span>
                </div>
              </div>
              <Button
                size="lg"
                className="w-full font-semibold shadow-md shadow-primary/20"
                onClick={() => setPinOpen(true)}
              >
                <ShieldCheck aria-hidden="true" className="h-4 w-4" />
                <span>Xác nhận bằng PIN</span>
              </Button>
            </section>
          )}
          {validId && !canConfirm && (
            <p className="rounded-xl border border-border/70 bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
              Đang khôi phục/đối soát lệnh. Không tự xác nhận lại lệnh có kết
              quả chưa rõ.
            </p>
          )}
          <Link
            to="/app"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            <span>Về ví</span>
          </Link>
        </div>

        <aside className="space-y-4 rounded-2xl bg-gradient-to-br from-[#00685b] via-[#005046] to-[#04332c] p-6 text-white shadow-md">
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-100/90">
            <Wallet aria-hidden="true" className="h-4 w-4" />
            <h2 className="font-semibold">Số dư khả dụng</h2>
          </div>
          <QueryBoundary query={wallet}>
            {(balance) => (
              <p className="text-2xl font-extrabold tracking-tight">
                {formatVndExact(balance.availableBalance)} ₫
              </p>
            )}
          </QueryBoundary>
          <p className="rounded-xl bg-white/10 p-3 text-xs leading-relaxed text-emerald-100/90">
            Tạo lệnh chưa trừ tiền. Số dư chỉ cập nhật theo kết quả máy chủ.
          </p>
        </aside>
      </div>
      {flow.order && (
        <PinModal
          open={pinOpen}
          onOpenChange={setPinOpen}
          paymentId={flow.order.id}
          amount={flow.order.amount}
          title="Xác nhận rút tiền"
          onSuccess={(token) => {
            setPinOpen(false)
            setError(undefined)
            void flow
              .confirm(token)
              .catch((reason) => setError(errorMessage(reason)))
          }}
        />
      )}
    </div>
  )
}
