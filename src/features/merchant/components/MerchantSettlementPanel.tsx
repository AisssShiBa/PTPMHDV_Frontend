import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowUpRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  History,
  Play,
  Wallet
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { errorMessage } from '@/lib/apiResponse'
import { formatDateTime, formatVnd } from '@/lib/format'
import { VIETNAM_BANKS } from '@/features/funding'
import {
  merchantApi,
  type MerchantSettlementMode,
  type MerchantWithdrawPayload
} from '../api/merchant.api'
import { merchantKeys, merchantQueries } from '../api/merchant.queries'

const MODE_LABELS: Record<MerchantSettlementMode, string> = {
  INSTANT_WALLET: 'Rút nhanh · Ví cá nhân',
  INSTANT_BANK: 'Rút nhanh · Ngân hàng',
  AUTO_T_PLUS_1: 'Đối soát tự động T+1'
}

const onlyDigits = (val: string, maxLen: number) => val.replace(/\D/g, '').slice(0, maxLen)

export function MerchantSettlementPanel({
  owner,
  merchantId,
  defaultBankAccount
}: {
  owner: string
  merchantId: string
  defaultBankAccount?: string | null
}) {
  const queryClient = useQueryClient()
  const walletQuery = useQuery(merchantQueries.wallet(owner, merchantId))
  const settlementsQuery = useQuery(merchantQueries.settlements(owner, merchantId))

  const [withdrawOpen, setWithdrawOpen] = useState(false)
  const [destinationType, setDestinationType] = useState<'PERSONAL_WALLET' | 'BANK_ACCOUNT'>('PERSONAL_WALLET')
  const [selectedBank, setSelectedBank] = useState('Vietcombank')
  const [withdrawBankAccount, setWithdrawBankAccount] = useState('')
  const [amount, setAmount] = useState('')
  const [pin, setPin] = useState('')
  const [formError, setFormError] = useState('')

  const [bankInput, setBankInput] = useState('')
  const [editingBank, setEditingBank] = useState(false)

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: merchantKeys.wallet(owner, merchantId) }),
      queryClient.invalidateQueries({ queryKey: merchantKeys.settlements(owner, merchantId) }),
      queryClient.invalidateQueries({ queryKey: ['wallet'] })
    ])
  }

  const withdrawMutation = useMutation({
    mutationFn: (payload: MerchantWithdrawPayload) => merchantApi.withdrawFunds(merchantId, payload),
    onSuccess: async (res) => {
      toast.success(`Đã rút ${formatVnd(res.settlement.netAmount)} tới ${res.settlement.destination}`)
      setWithdrawOpen(false)
      setAmount('')
      setPin('')
      setFormError('')
      await invalidateAll()
    },
    onError: (err) => {
      setFormError(errorMessage(err))
    }
  })

  const configMutation = useMutation({
    mutationFn: (payload: { autoSettleEnabled?: boolean; bankAccount?: string | null }) =>
      merchantApi.updateSettlementConfig(merchantId, payload),
    onSuccess: async () => {
      toast.success('Đã cập nhật cấu hình đối soát tự động (T+1)')
      setEditingBank(false)
      await queryClient.invalidateQueries({ queryKey: merchantKeys.settlements(owner, merchantId) })
      await queryClient.invalidateQueries({ queryKey: merchantKeys.me(owner) })
    },
    onError: (err) => {
      toast.error(errorMessage(err))
    }
  })

  const runT1Mutation = useMutation({
    mutationFn: () => merchantApi.runTPlusOne(merchantId),
    onSuccess: async (res) => {
      if (res.settlement) {
        toast.success(`Đã đối soát T+1 ${formatVnd(res.settlement.netAmount)} về ${res.settlement.destination}`)
      } else {
        toast.info('Không có số dư khả dụng để đối soát.')
      }
      await invalidateAll()
    },
    onError: (err) => {
      toast.error(errorMessage(err))
    }
  })

  const availableStr = (walletQuery.data?.availableBalance ?? '0').replace(/\.0+$/, '')
  const availableBigInt = /^\d+$/.test(availableStr) ? BigInt(availableStr) : 0n
  const summary = settlementsQuery.data
  const bankAccount = summary?.bankAccount ?? defaultBankAccount ?? null
  const autoSettleEnabled = summary?.autoSettleEnabled ?? true
  const autoSettleHour = summary?.autoSettleHour ?? 23
  const history = summary?.history ?? []

  const handleWithdrawSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    const cleanAmount = amount.trim()
    if (!/^[1-9]\d{0,11}$/.test(cleanAmount) || BigInt(cleanAmount) < 10_000n) {
      setFormError('Số tiền rút tối thiểu là 10.000 ₫.')
      return
    }
    if (BigInt(cleanAmount) > availableBigInt) {
      setFormError('Số tiền rút vượt quá số dư khả dụng của ví Merchant.')
      return
    }
    if (destinationType === 'BANK_ACCOUNT') {
      if (!selectedBank) {
        setFormError('Vui lòng chọn ngân hàng nhận tiền.')
        return
      }
      if (withdrawBankAccount.trim().length < 6) {
        setFormError('Vui lòng nhập số tài khoản ngân hàng (tối thiểu 6 ký tự).')
        return
      }
    }
    if (!/^\d{6}$/.test(pin)) {
      setFormError('Mã PIN giao dịch phải gồm đúng 6 chữ số.')
      return
    }
    withdrawMutation.mutate({
      amount: cleanAmount,
      destinationType,
      ...(destinationType === 'BANK_ACCOUNT'
        ? { bankName: selectedBank, bankAccount: withdrawBankAccount.trim() }
        : {}),
      pin
    })
  }

  return (
    <section className="grid gap-6 lg:grid-cols-12 items-start">
      {/* 1. Rút tiền nhanh thủ công (Instant Settlement) */}
      <div className="lg:col-span-6 rounded-2xl border border-border bg-card p-6 space-y-4 shadow-xs">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-foreground flex items-center gap-2">
              <ArrowUpRight className="h-4 w-4 text-primary" />
              <span>Rút tiền nhanh thủ công (Instant Settlement)</span>
            </h2>
            <p className="text-xs text-muted-foreground">
              Rút bất kỳ lúc nào về Ví cá nhân FinVault (tức thì, 0đ phí) hoặc Tài khoản ngân hàng liên kết (Napas 24/7).
            </p>
          </div>
          <Badge variant="secondary" className="shrink-0 text-[11px]">
            Xác thực PIN 6 số
          </Badge>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/30 p-3.5">
          <div>
            <p className="text-[11px] text-muted-foreground">Số dư khả dụng có thể rút</p>
            <p className="text-lg font-bold text-primary">{formatVnd(availableStr)}</p>
          </div>
          <Button
            type="button"
            disabled={availableBigInt < 10_000n}
            onClick={() => {
              setFormError('')
              setPin('')
              setWithdrawBankAccount(bankAccount ?? '')
              setAmount(availableBigInt > 0n ? availableBigInt.toString() : '')
              setWithdrawOpen(true)
            }}
          >
            <ArrowUpRight className="h-4 w-4" />
            <span>Rút tiền ngay</span>
          </Button>
        </div>
      </div>

      {/* 2. Đối soát tự động (T+1) */}
      <div className="lg:col-span-6 rounded-2xl border border-border bg-card p-6 space-y-4 shadow-xs">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-foreground flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-emerald-600" />
              <span>Đối soát tự động (T+1)</span>
            </h2>
            <p className="text-xs text-muted-foreground">
              Cuối ngày ({String(autoSettleHour).padStart(2, '0')}:59) hệ thống tự tổng kết doanh thu (phí MDR {(summary?.mdrRateBps ?? 0) / 100}%) và chuyển về ngân hàng liên kết vào sáng hôm sau.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant={autoSettleEnabled ? 'default' : 'outline'}
            disabled={configMutation.isPending}
            onClick={() => configMutation.mutate({ autoSettleEnabled: !autoSettleEnabled })}
          >
            {autoSettleEnabled ? 'Đang bật' : 'Đang tắt'}
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/30 p-3.5 text-xs">
          <div className="space-y-0.5">
            <p className="text-muted-foreground">Tài khoản ngân hàng nhận đối soát</p>
            <p className="font-mono font-semibold text-foreground">
              {bankAccount || 'Chưa liên kết tài khoản ngân hàng'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setBankInput(bankAccount ?? '')
                setEditingBank((prev) => !prev)
              }}
            >
              {bankAccount ? 'Đổi STK' : 'Liên kết STK'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!bankAccount || availableBigInt <= 0n || runT1Mutation.isPending}
              onClick={() => runT1Mutation.mutate()}
            >
              <Play className="h-3.5 w-3.5" />
              <span>{runT1Mutation.isPending ? 'Đang đối soát…' : 'Chạy T+1 ngay'}</span>
            </Button>
          </div>
        </div>

        {editingBank && (
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              const cleaned = bankInput.trim()
              if (cleaned.length < 6) {
                toast.error('Số tài khoản ngân hàng tối thiểu 6 ký tự.')
                return
              }
              configMutation.mutate({ bankAccount: cleaned })
            }}
          >
            <div className="flex-1 space-y-1">
              <Label htmlFor="merchant-bank-input" className="text-xs">
                Số tài khoản ngân hàng liên kết
              </Label>
              <Input
                id="merchant-bank-input"
                value={bankInput}
                onChange={(e) => setBankInput(e.target.value)}
                placeholder="VD: 9704198526191432198"
                disabled={configMutation.isPending}
              />
            </div>
            <Button type="submit" size="sm" disabled={configMutation.isPending}>
              Lưu STK
            </Button>
          </form>
        )}
      </div>

      {/* 3. Lịch sử rút tiền & đối soát */}
      {history.length > 0 && (
        <div className="lg:col-span-12 rounded-2xl border border-border bg-card p-6 space-y-4 shadow-xs">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <History className="h-4 w-4 text-primary" />
            <span>Lịch sử rút tiền &amp; đối soát Merchant</span>
          </h3>
          <ul className="divide-y divide-border/70">
            {history.slice(0, 8).map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[11px]">
                      {MODE_LABELS[item.mode]}
                    </Badge>
                    <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Hoàn tất
                    </span>
                  </div>
                  <p className="text-muted-foreground">
                    Đích nhận: <span className="font-medium text-foreground">{item.destination}</span> · {formatDateTime(item.createdAt)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-foreground">-{formatVnd(item.netAmount)}</p>
                  {item.feeAmount !== '0' && (
                    <p className="text-[11px] text-muted-foreground">Phí MDR: {formatVnd(item.feeAmount)}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Modal Rút tiền nhanh */}
      <Dialog open={withdrawOpen} onOpenChange={setWithdrawOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Rút tiền từ Ví Merchant</DialogTitle>
            <DialogDescription>
              Số dư khả dụng: <strong>{formatVnd(availableStr)}</strong>. Xác thực bằng mã PIN giao dịch 6 chữ số.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleWithdrawSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label className="text-xs font-semibold">Chọn đích nhận tiền</Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDestinationType('PERSONAL_WALLET')}
                  className={`rounded-xl border p-3 text-left text-xs transition-colors cursor-pointer ${
                    destinationType === 'PERSONAL_WALLET'
                      ? 'border-primary bg-primary/10 text-foreground'
                      : 'border-border bg-background text-muted-foreground hover:border-primary/40'
                  }`}
                >
                  <Wallet className="mb-1.5 h-4 w-4 text-primary" />
                  <p className="font-semibold text-foreground">Ví cá nhân FinVault</p>
                  <p className="text-[11px]">Tức thì · Miễn phí</p>
                </button>
                <button
                  type="button"
                  onClick={() => setDestinationType('BANK_ACCOUNT')}
                  className={`rounded-xl border p-3 text-left text-xs transition-colors cursor-pointer ${
                    destinationType === 'BANK_ACCOUNT'
                      ? 'border-primary bg-primary/10 text-foreground'
                      : 'border-border bg-background text-muted-foreground hover:border-primary/40'
                  }`}
                >
                  <Building2 className="mb-1.5 h-4 w-4 text-emerald-600" />
                  <p className="font-semibold text-foreground">Ngân hàng (Napas 24/7)</p>
                  <p className="truncate text-[11px]">Chọn ngân hàng &amp; STK</p>
                </button>
              </div>
            </div>

            {destinationType === 'BANK_ACCOUNT' && (
              <div className="space-y-3 rounded-xl border border-border/70 bg-muted/20 p-3">
                <div className="space-y-1.5">
                  <Label htmlFor="merchant-withdraw-bank" className="text-xs font-semibold">
                    Chọn ngân hàng
                  </Label>
                  <select
                    id="merchant-withdraw-bank"
                    value={selectedBank}
                    onChange={(e) => setSelectedBank(e.target.value)}
                    disabled={withdrawMutation.isPending}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    {VIETNAM_BANKS.map((bank) => (
                      <option key={bank.bin} value={bank.shortName}>
                        {bank.shortName} — {bank.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="merchant-withdraw-stk" className="text-xs font-semibold">
                    Số tài khoản ngân hàng
                  </Label>
                  <Input
                    id="merchant-withdraw-stk"
                    inputMode="numeric"
                    placeholder="Nhập số tài khoản nhận tiền"
                    value={withdrawBankAccount}
                    onChange={(e) => setWithdrawBankAccount(e.target.value.replace(/\s+/g, ''))}
                    disabled={withdrawMutation.isPending}
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="merchant-withdraw-amount" className="text-xs font-semibold">
                  Số tiền muốn rút (VND)
                </Label>
                <button
                  type="button"
                  className="text-xs font-medium text-primary hover:underline"
                  onClick={() => setAmount(availableBigInt.toString())}
                >
                  Rút toàn bộ
                </button>
              </div>
              <Input
                id="merchant-withdraw-amount"
                inputMode="numeric"
                placeholder="Tối thiểu 10.000"
                value={amount}
                onChange={(e) => setAmount(onlyDigits(e.target.value, 12))}
                disabled={withdrawMutation.isPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="merchant-withdraw-pin" className="text-xs font-semibold">
                Mã PIN giao dịch (6 chữ số)
              </Label>
              <Input
                id="merchant-withdraw-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="Nhập 6 chữ số mã PIN"
                value={pin}
                onChange={(e) => setPin(onlyDigits(e.target.value, 6))}
                disabled={withdrawMutation.isPending}
              />
            </div>

            {formError && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {formError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                disabled={withdrawMutation.isPending}
                onClick={() => setWithdrawOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit" loading={withdrawMutation.isPending}>
                Xác nhận rút tiền
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  )
}
