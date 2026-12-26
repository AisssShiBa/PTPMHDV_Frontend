import { Link } from 'react-router-dom'
import { Ticket, CheckCircle2, AlertCircle, Clock, X } from 'lucide-react'
import { formatDateTime, formatVnd, isValidMoneyInput } from '@/lib/format'
import { QueryBoundary } from '@/components/common/QueryBoundary'
import { EmptyState } from '@/components/common/EmptyState'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { useMyVouchers } from '../api/voucher.queries'
import { formatVoucherDiscount } from '../utils/voucherFormat'
import type { UserVoucher, VoucherPaymentType } from '../types/voucher.types'

export interface VoucherPickerModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  paymentType: VoucherPaymentType
  amount: string
  selectedCode: string | null
  onSelect: (code: string | null) => void
}

function PickerSkeleton() {
  return (
    <div className="space-y-3 py-2">
      {Array.from({ length: 3 }).map((_, index) => (
        <Skeleton key={index} className="h-20 w-full rounded-xl" />
      ))}
    </div>
  )
}

function isEligibleItem(item: UserVoucher): boolean {
  if (typeof item.eligible === 'boolean') return item.eligible
  if (typeof item.evaluation?.eligible === 'boolean') return item.evaluation.eligible
  return item.status === 'CLAIMED'
}

function getDiscountAmount(item: UserVoucher): string | null {
  const val = item.discountAmount ?? item.evaluation?.discountAmount
  return val && val !== '0' ? val : null
}

function getIneligibleReason(item: UserVoucher): string {
  const missingAmount = item.missingAmount ?? item.evaluation?.missingAmount
  if (missingAmount && missingAmount !== '0') {
    return `Mua thêm ${formatVnd(missingAmount)} để áp dụng`
  }
  const reason = item.reason ?? item.evaluation?.reason
  if (reason) return reason
  return 'Voucher chưa đủ điều kiện áp dụng cho giao dịch này.'
}

export function VoucherPickerModal({
  open,
  onOpenChange,
  paymentType,
  amount,
  selectedCode,
  onSelect
}: VoucherPickerModalProps) {
  const validAmount = isValidMoneyInput(amount) && amount !== '0'
  const query = useMyVouchers(
    {
      status: 'CLAIMED',
      paymentType,
      amount: validAmount ? amount : undefined
    },
    open && validAmount
  )

  const handleChoose = (code: string | null) => {
    onSelect(code)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Ticket className="h-5 w-5 text-primary" />
            <span>Chọn mã giảm giá</span>
          </DialogTitle>
          <DialogDescription>
            {validAmount
              ? `Áp dụng cho giao dịch trị giá ${formatVnd(amount)}.`
              : 'Vui lòng chọn số tiền giao dịch trước khi áp dụng voucher.'}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto pr-1 space-y-4 py-1">
          {!validAmount ? (
            <EmptyState
              icon={<Ticket className="h-6 w-6" />}
              title="Chưa có số tiền giao dịch"
              description="Vui lòng nhập hoặc tra cứu số tiền giao dịch trước khi chọn mã giảm giá."
            />
          ) : (
            <QueryBoundary
              query={query}
              skeleton={<PickerSkeleton />}
              emptyFallback={
                <EmptyState
                  icon={<Ticket className="h-6 w-6" />}
                  title="Kho Voucher của bạn đang trống"
                  description="Bạn chưa có mã giảm giá nào khả dụng. Hãy săn thêm ưu đãi tại Kho Voucher."
                  action={
                    <Button asChild size="sm" onClick={() => onOpenChange(false)}>
                      <Link to="/app/vouchers">Săn thêm voucher</Link>
                    </Button>
                  }
                />
              }
            >
              {(items: UserVoucher[]) => {
                const eligibleItems = items.filter(isEligibleItem)
                const ineligibleItems = items.filter((item) => !isEligibleItem(item))

                return (
                  <div className="space-y-5">
                    {/* Group 1: Eligible */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          Đủ điều kiện ({eligibleItems.length})
                        </h3>
                      </div>

                      {eligibleItems.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-border p-3 text-xs text-muted-foreground">
                          Chưa có mã nào đủ điều kiện cho giao dịch này.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {eligibleItems.map((item) => {
                            const isSelected = selectedCode === item.voucher.code
                            const estimatedDiscount = getDiscountAmount(item)

                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => handleChoose(item.voucher.code)}
                                className={`w-full text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                                  isSelected
                                    ? 'border-primary bg-primary/5 ring-1 ring-primary'
                                    : 'border-border bg-card hover:border-primary/50'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                      <Badge
                                        variant="outline"
                                        className="font-mono text-xs font-bold border-primary/40 text-primary"
                                      >
                                        {item.voucher.code}
                                      </Badge>
                                      {estimatedDiscount && (
                                        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-none text-[11px] font-semibold">
                                          Giảm {formatVnd(estimatedDiscount)}
                                        </Badge>
                                      )}
                                    </div>
                                    <p className="text-sm font-semibold text-foreground">
                                      {item.voucher.title}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                      {formatVoucherDiscount(item.voucher)} • Đơn tối thiểu{' '}
                                      {formatVnd(item.voucher.minOrderAmount)}
                                    </p>
                                    <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                                      <Clock className="h-3 w-3" />
                                      <span>HSD: {formatDateTime(item.voucher.endAt)}</span>
                                    </p>
                                  </div>

                                  {isSelected ? (
                                    <CheckCircle2 className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                                  ) : (
                                    <span className="text-xs font-semibold text-primary shrink-0 mt-0.5">
                                      Chọn
                                    </span>
                                  )}
                                </div>
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    {/* Group 2: Ineligible */}
                    {ineligibleItems.length > 0 && (
                      <div className="space-y-2.5">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                          Chưa đủ điều kiện ({ineligibleItems.length})
                        </h3>
                        <div className="space-y-2">
                          {ineligibleItems.map((item) => (
                            <div
                              key={item.id}
                              aria-disabled="true"
                              className="rounded-xl border border-border/70 bg-muted/40 p-3.5 opacity-70"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <Badge variant="outline" className="font-mono text-xs">
                                  {item.voucher.code}
                                </Badge>
                                <span className="text-[11px] text-muted-foreground">
                                  HSD: {formatDateTime(item.voucher.endAt)}
                                </span>
                              </div>
                              <p className="mt-1 text-sm font-medium text-foreground">
                                {item.voucher.title}
                              </p>
                              <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                <span>{getIneligibleReason(item)}</span>
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              }}
            </QueryBoundary>
          )}
        </div>

        <DialogFooter className="gap-2 border-t border-border pt-3 sm:justify-between">
          {selectedCode ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleChoose(null)}
              className="gap-1.5 text-destructive hover:text-destructive"
            >
              <X className="h-3.5 w-3.5" />
              <span>Bỏ chọn voucher</span>
            </Button>
          ) : (
            <Button asChild variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
              <Link to="/app/vouchers">Săn thêm voucher</Link>
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Đóng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
