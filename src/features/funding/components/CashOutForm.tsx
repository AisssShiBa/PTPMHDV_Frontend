import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatVndExact } from '@/lib/format'
import { VIETNAM_BANKS } from '../constants/banks'
import { cashoutInputSchema } from '../schemas/cashout.schema'
import type { CashOutInput } from '../types/funding.types'
export function CashOutForm({
  locked,
  onSubmit,
}: {
  locked: boolean
  onSubmit: (input: CashOutInput) => Promise<void>
}) {
  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<CashOutInput>({
    resolver: zodResolver(cashoutInputSchema),
    defaultValues: { amount: '', bankBin: '', accountNumber: '', destination: '' },
  })
  const amount = useWatch({ control, name: 'amount' })
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <fieldset
        disabled={locked}
        className="space-y-4 rounded-2xl border border-border bg-card p-6"
      >
        <legend className="px-2 font-bold">Tài khoản ngân hàng nhận</legend>
        <p className="text-sm text-muted-foreground">
          Chọn ngân hàng và nhập số tài khoản nhận tiền để thực hiện lệnh rút về tài khoản ngân hàng.
        </p>
        <div className="space-y-2">
          <label htmlFor="cashout-bank" className="text-sm font-medium block">
            Ngân hàng nhận
          </label>
          <select
            id="cashout-bank"
            {...register('bankBin')}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <option value="">-- Chọn ngân hàng --</option>
            {VIETNAM_BANKS.map((bank) => (
              <option key={bank.bin} value={bank.bin}>
                {bank.shortName} — {bank.name}
              </option>
            ))}
          </select>
          {errors.bankBin && (
            <p role="alert" className="text-sm text-destructive">
              {errors.bankBin.message}
            </p>
          )}
        </div>
        <div className="space-y-2">
          <label
            htmlFor="cashout-account-number"
            className="text-sm font-medium block"
          >
            Số tài khoản nhận
          </label>
          <Input
            id="cashout-account-number"
            inputMode="numeric"
            autoComplete="off"
            placeholder="Nhập số tài khoản ngân hàng"
            {...register('accountNumber')}
          />
          {errors.accountNumber && (
            <p role="alert" className="text-sm text-destructive">
              {errors.accountNumber.message}
            </p>
          )}
        </div>
      </fieldset>
      <fieldset
        disabled={locked}
        className="space-y-4 rounded-2xl border border-border bg-card p-6"
      >
        <legend className="px-2 font-bold">Số tiền cần rút</legend>
        <label htmlFor="cashout-amount" className="text-sm font-medium block">
          Số tiền rút (VND)
        </label>
        <div className="flex items-center justify-center gap-2 max-w-sm mx-auto h-16 rounded-2xl bg-background border-2 border-primary/50 hover:border-primary/80 focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/20 shadow-sm px-5 transition-all">
          <Input
            id="cashout-amount"
            inputMode="numeric"
            autoComplete="off"
            placeholder="0 đ"
            {...register('amount')}
            aria-invalid={Boolean(errors.amount)}
            aria-describedby="cashout-amount-help"
            className="text-center font-bold tracking-tight tabular-nums text-2xl sm:text-3xl md:text-3xl leading-none text-primary placeholder:text-muted-foreground/45 placeholder:font-bold placeholder:text-2xl sm:placeholder:text-3xl border-none shadow-none bg-transparent focus-visible:ring-0 h-full px-0 py-0"
          />
          {amount && (
            <span className="text-2xl sm:text-3xl font-bold leading-none text-primary shrink-0">
              ₫
            </span>
          )}
        </div>
        {errors.amount ? (
          <p id="cashout-amount-help" role="alert" className="text-sm text-center text-destructive">
            {errors.amount.message}
          </p>
        ) : (
          <p id="cashout-amount-help" className="text-sm text-center text-muted-foreground">
            Số tiền rút tối thiểu 10.000 VND; nhập chữ số, không nhập dấu phân cách.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {['50000', '100000', '200000', '500000', '1000000'].map((value) => (
            <Button
              type="button"
              variant={amount === value ? 'default' : 'outline'}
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
      <Button type="submit" size="lg" disabled={locked} className="w-full font-semibold shadow-md shadow-primary/20">
        Tạo lệnh rút tiền
      </Button>
    </form>
  )
}
