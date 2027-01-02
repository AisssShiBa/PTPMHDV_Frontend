import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Delete,
  Eye,
  EyeOff,
  History,
  ShieldCheck,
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
  INSTANT_WALLET: 'Rút về ví cá nhân',
  INSTANT_BANK: 'Rút về ngân hàng',
  AUTO_T_PLUS_1: 'Đối soát T+1'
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
  const [withdrawStep, setWithdrawStep] = useState<'form' | 'pin'>('form')
  const [destinationType, setDestinationType] = useState<'PERSONAL_WALLET' | 'BANK_ACCOUNT'>('PERSONAL_WALLET')
  const [selectedBank, setSelectedBank] = useState('Vietcombank')
  const [withdrawBankAccount, setWithdrawBankAccount] = useState('')
  const [amount, setAmount] = useState('')
  const [pinDigits, setPinDigits] = useState<string[]>(['', '', '', '', '', ''])
  const [showPin, setShowPin] = useState(false)
  const [formError, setFormError] = useState('')
  const pinInputRefs = useRef<(HTMLInputElement | null)[]>([])

  const pin = pinDigits.join('')
  const resetPin = () => {
    setPinDigits(['', '', '', '', '', ''])
    setShowPin(false)
  }

  const handlePinDigitChange = (index: number, raw: string) => {
    const val = raw.replace(/\D/g, '').slice(-1)
    setFormError('')
    setPinDigits((prev) => {
      const next = [...prev]
      next[index] = val
      return next
    })
    if (val && index < 5) {
      pinInputRefs.current[index + 1]?.focus()
    }
  }

  const handlePinKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !pinDigits[index] && index > 0) {
      pinInputRefs.current[index - 1]?.focus()
    }
  }

  const handlePinPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault()
    const pasted = onlyDigits(e.clipboardData.getData('text'), 6)
    if (!pasted) return
    setFormError('')
    const next = ['', '', '', '', '', '']
    for (let i = 0; i < pasted.length; i++) next[i] = pasted[i]
    setPinDigits(next)
    pinInputRefs.current[Math.min(pasted.length, 5)]?.focus()
  }

  const handlePinVirtualKey = (key: string) => {
    if (withdrawMutation.isPending) return
    setFormError('')
    if (key === 'del') {
      const lastFilled = [...pinDigits].reverse().findIndex((d) => d !== '')
      if (lastFilled === -1) return
      const idx = 5 - lastFilled
      setPinDigits((prev) => {
        const next = [...prev]
        next[idx] = ''
        return next
      })
      pinInputRefs.current[idx]?.focus()
      return
    }
    const firstEmpty = pinDigits.findIndex((d) => d === '')
    if (firstEmpty === -1) return
    setPinDigits((prev) => {
      const next = [...prev]
      next[firstEmpty] = key
      return next
    })
    if (firstEmpty < 5) pinInputRefs.current[firstEmpty + 1]?.focus()
  }

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: merchantKeys.wallet(owner, merchantId) }),
      queryClient.invalidateQueries({ queryKey: merchantKeys.settlements(owner, merchantId) }),
      queryClient.invalidateQueries({ queryKey: ['wallets'] }),
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    ])
  }

  const withdrawMutation = useMutation({
    mutationFn: (payload: MerchantWithdrawPayload) => merchantApi.withdrawFunds(merchantId, payload),
    onSuccess: async (res) => {
      toast.success(`Đã rút ${formatVnd(res.settlement.netAmount)} tới ${res.settlement.destination}`)
      setWithdrawOpen(false)
      setWithdrawStep('form')
      setAmount('')
      resetPin()
      setFormError('')
      await invalidateAll()
    },
    onError: (err) => {
      setFormError(errorMessage(err))
    }
  })

  const availableStr = (walletQuery.data?.availableBalance ?? '0').replace(/\.0+$/, '')
  const availableBigInt = /^\d+$/.test(availableStr) ? BigInt(availableStr) : 0n
  const summary = settlementsQuery.data
  const bankAccount = summary?.bankAccount ?? defaultBankAccount ?? null
  const history = summary?.history ?? []

  const handleContinueToPin = (e: React.FormEvent) => {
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
    resetPin()
    setWithdrawStep('pin')
  }

  const handleConfirmPinSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    if (!/^\d{6}$/.test(pin)) {
      setFormError('Mã PIN giao dịch phải gồm đúng 6 chữ số.')
      return
    }
    withdrawMutation.mutate({
      amount: amount.trim(),
      destinationType,
      ...(destinationType === 'BANK_ACCOUNT'
        ? { bankName: selectedBank, bankAccount: withdrawBankAccount.trim() }
        : {}),
      pin
    })
  }

  return (
    <section className="space-y-6">
      {/* Rút tiền nhanh thủ công (Instant Settlement) */}
      <div className="rounded-2xl border border-border bg-card p-6 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-foreground flex items-center gap-2">
              <ArrowUpRight className="h-4 w-4 text-primary" />
              <span>Rút tiền từ Ví Merchant</span>
            </h2>
            <p className="text-xs text-muted-foreground">
              Rút bất kỳ lúc nào về Ví cá nhân FinVault (tức thì, 0đ phí) hoặc Tài khoản ngân hàng (chuyển nhanh Napas 24/7).
            </p>
          </div>
          <Badge variant="secondary" className="shrink-0 text-[11px]">
            Xác thực PIN 6 số
          </Badge>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/30 p-4">
          <div>
            <p className="text-[11px] text-muted-foreground">Số dư khả dụng có thể rút</p>
            <p className="text-xl font-bold text-primary">{formatVnd(availableStr)}</p>
          </div>
          <Button
            type="button"
            disabled={availableBigInt < 10_000n}
            onClick={() => {
              setFormError('')
              resetPin()
              setWithdrawStep('form')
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

      {/* Lịch sử rút tiền Merchant */}
      {history.length > 0 && (
        <div className="rounded-2xl border border-border bg-card p-6 space-y-4 shadow-xs">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <History className="h-4 w-4 text-primary" />
            <span>Lịch sử rút tiền Merchant</span>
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
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Modal Rút tiền (Bước 1: Thông tin -> Bước 2: Nhập PIN xác nhận) */}
      <Dialog
        open={withdrawOpen}
        onOpenChange={(next) => {
          if (!withdrawMutation.isPending) {
            setWithdrawOpen(next)
            if (!next) {
              setWithdrawStep('form')
              resetPin()
              setFormError('')
            }
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {withdrawStep === 'form' ? 'Rút tiền từ Ví Merchant' : 'Xác thực mã PIN giao dịch'}
            </DialogTitle>
            <DialogDescription>
              {withdrawStep === 'form' ? (
                <>Số dư khả dụng: <strong>{formatVnd(availableStr)}</strong>. Chọn đích nhận và nhập số tiền muốn rút.</>
              ) : (
                'Nhập mã PIN giao dịch 6 chữ số để xác nhận chuyển tiền.'
              )}
            </DialogDescription>
          </DialogHeader>

          {withdrawStep === 'form' ? (
            <form onSubmit={handleContinueToPin} className="space-y-4">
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
                />
              </div>

              {formError && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="ghost" onClick={() => setWithdrawOpen(false)}>
                  Hủy
                </Button>
                <Button type="submit">
                  Rút tiền
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleConfirmPinSubmit} className="space-y-4">
              <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Đích nhận</span>
                  <span className="font-semibold text-foreground">
                    {destinationType === 'PERSONAL_WALLET'
                      ? 'Ví cá nhân FinVault'
                      : `${selectedBank} · ${withdrawBankAccount.trim()}`}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Số tiền rút</span>
                  <span className="text-sm font-bold text-primary">{formatVnd(amount)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Phí giao dịch</span>
                  <span className="font-medium text-emerald-600">0 ₫</span>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex justify-center items-center gap-2 sm:gap-2.5 py-1">
                  {pinDigits.map((digit, index) => (
                    <div key={index} className="relative">
                      <input
                        ref={(el) => {
                          pinInputRefs.current[index] = el
                        }}
                        autoFocus={index === 0}
                        aria-label={`Chữ số PIN ${index + 1}`}
                        type="text"
                        name={`finvault-merchant-pin-digit-${index}`}
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="off"
                        spellCheck={false}
                        data-lpignore="true"
                        data-1p-ignore="true"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        disabled={withdrawMutation.isPending}
                        onChange={(e) => handlePinDigitChange(index, e.target.value)}
                        onKeyDown={(e) => handlePinKeyDown(index, e)}
                        onPaste={handlePinPaste}
                        className={`w-10 h-11 sm:w-11 sm:h-12 text-center text-lg font-bold rounded-xl border bg-background outline-none transition-all duration-150 ${
                          showPin ? 'text-foreground' : 'text-transparent caret-primary'
                        } ${
                          digit
                            ? 'border-primary ring-2 ring-primary/15'
                            : 'border-input focus:border-primary focus:ring-2 focus:ring-primary/20'
                        } ${formError ? 'border-destructive ring-destructive/20' : ''}`}
                      />
                      {!showPin && digit && (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                          <div className="h-3 w-3 rounded-full bg-primary" />
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
                  <div className="flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Xác thực PIN 6 chữ số</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    className="flex items-center gap-1 text-primary hover:underline font-medium cursor-pointer"
                  >
                    {showPin ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    <span>{showPin ? 'Ẩn mã PIN' : 'Hiện mã PIN'}</span>
                  </button>
                </div>

                {/* Bàn phím số ảo đồng nhất với PinModal */}
                <div className="grid grid-cols-3 gap-1.5 max-w-[260px] mx-auto pt-1">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => handlePinVirtualKey(num)}
                      disabled={withdrawMutation.isPending}
                      className="h-9 rounded-xl bg-muted/60 hover:bg-muted font-bold text-sm text-foreground transition-all duration-100 active:scale-95 flex items-center justify-center shadow-xs cursor-pointer disabled:opacity-50"
                    >
                      {num}
                    </button>
                  ))}
                  <div />
                  <button
                    type="button"
                    onClick={() => handlePinVirtualKey('0')}
                    disabled={withdrawMutation.isPending}
                    className="h-9 rounded-xl bg-muted/60 hover:bg-muted font-bold text-sm text-foreground transition-all duration-100 active:scale-95 flex items-center justify-center shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePinVirtualKey('del')}
                    disabled={withdrawMutation.isPending}
                    aria-label="Xóa ký tự vừa nhập"
                    className="h-9 rounded-xl bg-muted/40 hover:bg-muted/80 text-muted-foreground hover:text-foreground transition-all duration-100 active:scale-95 flex items-center justify-center shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <Delete className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {formError && (
                <p role="alert" className="text-xs font-medium text-destructive text-center">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={withdrawMutation.isPending}
                  onClick={() => {
                    setWithdrawStep('form')
                    resetPin()
                    setFormError('')
                  }}
                >
                  Quay lại
                </Button>
                <Button type="submit" disabled={pin.length !== 6} loading={withdrawMutation.isPending}>
                  Xác nhận chuyển tiền
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
