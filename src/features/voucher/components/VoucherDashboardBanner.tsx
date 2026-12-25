import { Link } from 'react-router-dom'
import { Ticket, ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useMyVouchers } from '../api/voucher.queries'

export function VoucherDashboardBanner() {
  const { data, isLoading, isError } = useMyVouchers({ status: 'CLAIMED' })
  const usableCount = data?.length ?? 0

  return (
    <Card className="border-primary/25 bg-gradient-to-r from-primary/10 via-primary/5 to-card shadow-xs">
      <CardContent className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 py-4 px-5">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
            <Ticket className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-foreground">Kho Voucher &amp; Ưu đãi</p>
            {isLoading ? (
              <Skeleton className="h-4 w-52 mt-1" />
            ) : isError ? (
              <p className="text-xs text-muted-foreground">
                Khám phá và lưu mã giảm giá cho giao dịch thanh toán QR &amp; tiện ích.
              </p>
            ) : usableCount > 0 ? (
              <p className="text-xs text-muted-foreground">
                Bạn đang có{' '}
                <span className="font-bold text-primary">{usableCount} mã giảm giá</span> có thể sử
                dụng ngay.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Bạn chưa lưu mã nào. Săn ngay ưu đãi giảm giá tại Kho Voucher!
              </p>
            )}
          </div>
        </div>

        <Button asChild size="sm" className="shrink-0 gap-1.5">
          <Link to="/app/vouchers">
            <span>Mở Kho Voucher</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  )
}
