import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Ticket, Gift, Clock, CheckCircle2, Sparkles, ArrowRight } from 'lucide-react'
import { toast } from 'sonner'
import { errorMessage } from '@/lib/apiResponse'
import { formatDateTime, formatVnd } from '@/lib/format'
import { PageHeader } from '@/components/common/PageHeader'
import { QueryBoundary } from '@/components/common/QueryBoundary'
import { EmptyState } from '@/components/common/EmptyState'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { useAvailableVouchers, useClaimVoucher, useMyVouchers } from '../api/voucher.queries'
import {
  computeQuotaPercent,
  formatApplicableTypes,
  formatVoucherDiscount,
  getUserVoucherStatusLabel
} from '../utils/voucherFormat'
import type { AvailableVoucher, UserVoucher, UserVoucherStatus } from '../types/voucher.types'

const MY_STATUS_FILTERS: Array<{ value: UserVoucherStatus; label: string }> = [
  { value: 'CLAIMED', label: 'Có thể dùng' },
  { value: 'RESERVED', label: 'Đang giữ' },
  { value: 'USED', label: 'Đã dùng' },
  { value: 'EXPIRED', label: 'Hết hạn' }
]

function VoucherCardGridSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 3 }).map((_, index) => (
        <Card key={index} className="border-border">
          <CardHeader className="space-y-2">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-4 w-full" />
          </CardHeader>
          <CardContent className="space-y-3">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-2 w-full" />
          </CardContent>
          <CardFooter>
            <Skeleton className="h-9 w-full" />
          </CardFooter>
        </Card>
      ))}
    </div>
  )
}

function statusBadgeClass(status: UserVoucherStatus): string {
  switch (status) {
    case 'CLAIMED':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
    case 'RESERVED':
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30'
    case 'USED':
      return 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30'
    case 'EXPIRED':
      return 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30'
  }
}

export function VouchersWorkspace() {
  const [activeTab, setActiveTab] = useState<'available' | 'mine'>('available')
  const [statusFilter, setStatusFilter] = useState<UserVoucherStatus>('CLAIMED')
  const [claimingCode, setClaimingCode] = useState<string | null>(null)

  const availableQuery = useAvailableVouchers()
  const myVouchersQuery = useMyVouchers({ status: statusFilter })
  const claimMutation = useClaimVoucher()

  const handleClaim = async (voucher: AvailableVoucher) => {
    setClaimingCode(voucher.code)
    try {
      await claimMutation.mutateAsync(voucher.code)
      toast.success(`Đã lưu mã ${voucher.code} vào Kho Voucher của bạn.`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setClaimingCode(null)
    }
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <PageHeader
        title="Kho Voucher & Ưu đãi"
        description="Săn mã giảm giá và quản lý các ưu đãi cho thanh toán QR, nạp điện thoại và hóa đơn."
      />

      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as 'available' | 'mine')}
        className="space-y-6"
      >
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="available" className="gap-2">
            <Sparkles className="h-4 w-4" />
            <span>Săn Voucher</span>
          </TabsTrigger>
          <TabsTrigger value="mine" className="gap-2">
            <Ticket className="h-4 w-4" />
            <span>Kho Voucher của tôi</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="available" className="space-y-4">
          <QueryBoundary
            query={availableQuery}
            skeleton={<VoucherCardGridSkeleton />}
            emptyFallback={
              <EmptyState
                icon={<Gift className="h-6 w-6" />}
                title="Chưa có voucher nào đang mở"
                description="Hiện tại chưa có chương trình khuyến mãi khả dụng. Vui lòng quay lại sau."
              />
            }
          >
            {(vouchers: AvailableVoucher[]) => (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {vouchers.map((voucher) => {
                  const isLimitReached =
                    voucher.isClaimedByMe && voucher.claimedCountByMe >= voucher.perUserLimit
                  const isOutOfQuota = voucher.remainingQuota <= 0
                  const isClaimingThis = claimMutation.isPending && claimingCode === voucher.code
                  const quotaPercent = computeQuotaPercent(voucher.usedCount, voucher.totalQuota)

                  return (
                    <Card
                      key={voucher.id}
                      className="flex flex-col justify-between border-border hover:border-primary/40 transition-colors"
                    >
                      <CardHeader className="pb-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="outline" className="font-mono text-xs font-bold border-primary/40 text-primary">
                            {voucher.code}
                          </Badge>
                          <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-none text-xs font-semibold">
                            {formatVoucherDiscount(voucher)}
                          </Badge>
                        </div>
                        <CardTitle className="text-base font-bold leading-snug">
                          {voucher.title}
                        </CardTitle>
                      </CardHeader>

                      <CardContent className="space-y-3 text-xs text-muted-foreground">
                        <div className="space-y-1">
                          <p>
                            Đơn tối thiểu:{' '}
                            <span className="font-semibold text-foreground">
                              {formatVnd(voucher.minOrderAmount)}
                            </span>
                          </p>
                          <p>
                            Áp dụng:{' '}
                            <span className="font-medium text-foreground">
                              {formatApplicableTypes(voucher.applicableTypes)}
                            </span>
                          </p>
                          <p className="flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 shrink-0" />
                            <span>HSD: {formatDateTime(voucher.endAt)}</span>
                          </p>
                        </div>

                        <div className="space-y-1.5 pt-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span>
                              Đã dùng: {voucher.usedCount}/{voucher.totalQuota}
                            </span>
                            <span className="font-semibold text-foreground">
                              Còn lại: {voucher.remainingQuota}
                            </span>
                          </div>
                          <Progress value={quotaPercent} className="h-1.5" />
                        </div>
                      </CardContent>

                      <CardFooter className="pt-2">
                        {isLimitReached ? (
                          <Button type="button" variant="secondary" className="w-full gap-1.5" disabled>
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            <span>Đã lưu</span>
                          </Button>
                        ) : isOutOfQuota ? (
                          <Button type="button" variant="outline" className="w-full" disabled>
                            Hết lượt
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            className="w-full"
                            disabled={claimMutation.isPending}
                            loading={isClaimingThis}
                            onClick={() => void handleClaim(voucher)}
                          >
                            Lưu mã
                          </Button>
                        )}
                      </CardFooter>
                    </Card>
                  )
                })}
              </div>
            )}
          </QueryBoundary>
        </TabsContent>

        <TabsContent value="mine" className="space-y-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc trạng thái voucher của tôi">
            {MY_STATUS_FILTERS.map((filter) => (
              <Button
                key={filter.value}
                type="button"
                size="sm"
                variant={statusFilter === filter.value ? 'default' : 'outline'}
                onClick={() => setStatusFilter(filter.value)}
              >
                {filter.label}
              </Button>
            ))}
          </div>

          <QueryBoundary
            query={myVouchersQuery}
            skeleton={<VoucherCardGridSkeleton />}
            emptyFallback={
              <EmptyState
                icon={<Ticket className="h-6 w-6" />}
                title="Chưa có voucher trong mục này"
                description="Bạn có thể chuyển sang tab Săn Voucher để lưu thêm ưu đãi mới."
                action={
                  <Button type="button" variant="outline" onClick={() => setActiveTab('available')}>
                    Đi tới Săn Voucher
                  </Button>
                }
              />
            }
          >
            {(items: UserVoucher[]) => (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((item) => (
                  <Card key={item.id} className="flex flex-col justify-between border-border">
                    <CardHeader className="pb-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline" className="font-mono text-xs font-bold border-primary/40 text-primary">
                          {item.voucher.code}
                        </Badge>
                        <Badge variant="outline" className={`text-xs font-semibold ${statusBadgeClass(item.status)}`}>
                          {getUserVoucherStatusLabel(item.status)}
                        </Badge>
                      </div>
                      <CardTitle className="text-base font-bold leading-snug">
                        {item.voucher.title}
                      </CardTitle>
                    </CardHeader>

                    <CardContent className="space-y-1.5 text-xs text-muted-foreground">
                      <p className="text-sm font-bold text-primary">
                        {formatVoucherDiscount(item.voucher)}
                      </p>
                      <p>
                        Đơn tối thiểu:{' '}
                        <span className="font-semibold text-foreground">
                          {formatVnd(item.voucher.minOrderAmount)}
                        </span>
                      </p>
                      <p>
                        Áp dụng:{' '}
                        <span className="font-medium text-foreground">
                          {formatApplicableTypes(item.voucher.applicableTypes)}
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>HSD: {formatDateTime(item.voucher.endAt)}</span>
                      </p>
                      {item.usedAt && (
                        <p>Đã dùng lúc: {formatDateTime(item.usedAt)}</p>
                      )}
                    </CardContent>

                    <CardFooter className="pt-2">
                      {item.status === 'CLAIMED' ? (
                        <Button asChild variant="default" size="sm" className="w-full gap-1.5">
                          <Link to="/app/utilities">
                            <span>Dùng ngay</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                      ) : (
                        <Button type="button" variant="outline" size="sm" className="w-full" disabled>
                          {getUserVoucherStatusLabel(item.status)}
                        </Button>
                      )}
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </QueryBoundary>
        </TabsContent>
      </Tabs>
    </div>
  )
}
