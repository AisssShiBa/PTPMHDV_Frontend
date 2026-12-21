import { useState } from 'react'
import { useAuthStore } from '@/features/auth'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { errorMessage } from '@/lib/apiResponse'
import { formatVndExact } from '@/lib/format'
import { topupInputSchema } from '../schemas/topup.schema'
import type { TopupProvider } from '../types/funding.types'
import { useTopupFlow } from '../hooks/useTopupFlow'
import { topupNavigation, validateTopupRedirect } from '../api/topupRedirect'
export function TopupForm() {
  const owner = useAuthStore((state) => state.user?.id)
  return <TopupFormSession key={owner ?? 'anonymous'} />
}
function TopupFormSession() {
  const flow = useTopupFlow()
  const [provider, setProvider] = useState<TopupProvider>('vnpay')
  const [error, setError] = useState<string>()
  const [createdId, setCreatedId] = useState<string>()
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors },
  } = useForm<{ amount: string }>({
    resolver: zodResolver(topupInputSchema),
    defaultValues: { amount: '' },
  })
  const amount = useWatch({ control, name: 'amount' })
  const busy =
    ['CREATING', 'REDIRECTING', 'UNKNOWN'].includes(flow.phase) ||
    Boolean(createdId)
  return (
    <form
      className="space-y-6"
      onSubmit={handleSubmit(async (input) => {
        setError(undefined)
        try {
          const result = await flow.create(
            input.amount,
            provider === 'payos' ? 'payos' : undefined,
          )
          if (!result) return
          setCreatedId(result.topupId)
          const target = validateTopupRedirect(result.paymentUrl)
          topupNavigation.redirect(target)
        } catch (reason) {
          setError(errorMessage(reason))
        }
      })}
    >
      <fieldset
        disabled={busy}
        className="space-y-4 rounded-2xl border border-border bg-card p-6"
      >
        <legend className="px-2 font-bold">Số tiền muốn nạp</legend>
        <label htmlFor="topup-amount" className="text-sm font-medium block">
          Nhập số tiền nạp (VND)
        </label>
        <div className="flex items-center justify-center gap-2 max-w-sm mx-auto h-16 rounded-2xl bg-background border-2 border-primary/50 hover:border-primary/80 focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/20 shadow-sm px-5 transition-all">
          <Input
            id="topup-amount"
            inputMode="numeric"
            autoComplete="off"
            placeholder="0 đ"
            {...register('amount')}
            aria-invalid={Boolean(errors.amount)}
            aria-describedby="topup-amount-help"
            className="text-center font-bold tracking-tight tabular-nums text-2xl sm:text-3xl md:text-3xl leading-none text-primary placeholder:text-muted-foreground/45 placeholder:font-bold placeholder:text-2xl sm:placeholder:text-3xl border-none shadow-none bg-transparent focus-visible:ring-0 h-full px-0 py-0"
          />
          {amount && (
            <span className="text-2xl sm:text-3xl font-bold leading-none text-primary shrink-0">
              ₫
            </span>
          )}
        </div>
        <p id="topup-amount-help" className="text-sm text-center text-muted-foreground">
          {errors.amount?.message ??
            'Từ 10.000 đến 100.000.000 VND; nhập chữ số, không nhập dấu phân cách.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {['50000', '100000', '200000', '500000', '1000000'].map((value) => (
            <Button
              variant={amount === value ? 'default' : 'outline'}
              type="button"
              key={value}
              onClick={() =>
                setValue('amount', value, { shouldValidate: true })
              }
            >
              {formatVndExact(value)} ₫
            </Button>
          ))}
        </div>
      </fieldset>
      <section className="space-y-3 rounded-2xl border border-border bg-card p-6">
        <h2 className="font-bold">Phương thức thanh toán</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => setProvider('vnpay')}
            aria-pressed={provider === 'vnpay'}
            className={`rounded-xl border-2 p-5 text-left transition-colors ${
              provider === 'vnpay'
                ? 'border-primary bg-primary/5'
                : 'border-border bg-background hover:border-primary/40'
            }`}
          >
            <strong>VNPAY Sandbox</strong>
            <p className="mt-2 text-sm text-muted-foreground">
              Thanh toán thử nghiệm qua cổng VNPAY. Kết quả được xác nhận từ máy
              chủ.
            </p>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setProvider('payos')}
            aria-pressed={provider === 'payos'}
            className={`rounded-xl border-2 p-5 text-left transition-colors ${
              provider === 'payos'
                ? 'border-primary bg-primary/5'
                : 'border-border bg-background hover:border-primary/40'
            }`}
          >
            <strong>payOS VietQR</strong>
            <p className="mt-2 text-sm text-muted-foreground">
              Chuyển khoản nhanh qua mã VietQR payOS. Tự động ghi có khi ngân
              hàng xác nhận.
            </p>
          </button>
        </div>
      </section>
      {import.meta.env.VITE_USE_MOCK === 'true' && (
        <p role="status">
          Mô phỏng HTTP: không phải giao dịch VNPAY sandbox thực.
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl border border-destructive/30 p-4">
          {error}
        </p>
      )}
      {flow.phase === 'UNKNOWN' && (
        <p role="status">
          Chưa rõ yêu cầu đã được tạo hay chưa. Kiểm tra lịch sử trước khi thực
          hiện giao dịch khác.
        </p>
      )}
      {createdId && (
        <Link
          className="block text-primary underline"
          to={'/app/topup/result?topupId=' + createdId}
        >
          Kiểm tra lệnh vừa tạo
        </Link>
      )}
      <Button type="submit" className="w-full" disabled={busy}>
        {flow.phase === 'CREATING'
          ? 'Đang tạo yêu cầu…'
          : createdId
            ? 'Đã tạo yêu cầu'
            : flow.phase === 'REDIRECTING'
              ? provider === 'payos'
                ? 'Đang chuyển tới payOS…'
                : 'Đang chuyển tới VNPAY…'
              : provider === 'payos'
                ? 'Tiếp tục tới payOS VietQR'
                : 'Tiếp tục tới VNPAY'}
      </Button>
    </form>
  )
}
