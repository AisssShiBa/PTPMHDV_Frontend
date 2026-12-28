import { ArrowLeft, CheckCircle2, Clock, RefreshCw, ShieldCheck, Ticket, XCircle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { formatDateTime, formatVnd } from '@/lib/format'
import type { TravelBookingStatus, TravelBookingView, TravelKind } from '../types'

interface TravelBookingStatusPanelProps {
  booking: TravelBookingView
  onReset: () => void
  onResumePay?: () => void
  notice?: string | null
}

const STATUS_BADGE: Record<TravelBookingStatus, { label: string; tone: string }> = {
  PENDING_PAYMENT: {
    label: 'Chờ xác nhận PIN',
    tone: 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
  },
  CONFIRMED: {
    label: 'Đã xuất vé (Thành công)',
    tone: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
  },
  FAILED: {
    label: 'Đặt vé thất bại',
    tone: 'bg-destructive/15 text-destructive'
  },
  EXPIRED: {
    label: 'Hết hạn thanh toán',
    tone: 'bg-muted text-muted-foreground'
  },
  REFUNDED: {
    label: 'Đã hoàn tiền',
    tone: 'bg-sky-500/15 text-sky-700 dark:text-sky-400'
  }
}

const KIND_LABEL: Record<TravelKind, string> = {
  TRAIN: 'Vé tàu hỏa (mô phỏng)',
  BUS: 'Vé xe buýt (mô phỏng)',
  MOVIE: 'Vé xem phim (mô phỏng)'
}

export function TravelBookingStatusPanel({
  booking,
  onReset,
  onResumePay,
  notice
}: TravelBookingStatusPanelProps) {
  const meta = STATUS_BADGE[booking.status]
  const isSuccess = booking.status === 'CONFIRMED'
  const isPending = booking.status === 'PENDING_PAYMENT'

  return (
    <Card className="mx-auto max-w-2xl border-border shadow-md animate-in fade-in-50 duration-200">
      <CardContent className="space-y-5 p-6 sm:p-8">
        <div className="flex flex-col items-center space-y-2 text-center">
          <div
            className={`flex h-14 w-14 items-center justify-center rounded-full ${
              isSuccess
                ? 'bg-emerald-500/15 text-emerald-600'
                : isPending
                  ? 'bg-amber-500/15 text-amber-600'
                  : 'bg-destructive/15 text-destructive'
            }`}
          >
            {isSuccess ? (
              <CheckCircle2 className="h-8 w-8" />
            ) : isPending ? (
              <Clock className="h-8 w-8 animate-pulse" />
            ) : (
              <XCircle className="h-8 w-8" />
            )}
          </div>
          <Badge className={`border-none text-xs font-semibold ${meta.tone}`}>{meta.label}</Badge>
          <h2 className="text-xl font-bold text-foreground">{booking.operator}</h2>
          <p className="font-mono text-sm font-bold text-primary">
            Mã đặt vé: {booking.bookingCode}
          </p>
        </div>

        <div className="space-y-2.5 rounded-xl border border-border bg-muted/30 p-4 text-xs sm:text-sm">
          <div className="flex items-center justify-between gap-4">
            <span className="text-muted-foreground">Loại dịch vụ</span>
            <span className="font-semibold text-foreground">{KIND_LABEL[booking.kind]}</span>
          </div>
          <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-2.5">
            <span className="text-muted-foreground">Hành trình / Phòng chiếu</span>
            <span className="text-right font-semibold text-foreground">
              {booking.from} → {booking.to}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-2.5">
            <span className="text-muted-foreground">Ngày & Giờ</span>
            <span className="font-semibold text-foreground">
              {booking.departDate} ({booking.departTime} - {booking.arriveTime})
            </span>
          </div>
          <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-2.5">
            <span className="text-muted-foreground">Người đặt / Ghế</span>
            <span className="text-right font-semibold text-foreground">
              {booking.passengerName} ({booking.passengerPhone}) • {booking.seatOrClass}
            </span>
          </div>
          {booking.voucherCode && (
            <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-2.5">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <Ticket className="h-3.5 w-3.5 text-primary" />
                Mã giảm giá
              </span>
              <Badge variant="outline" className="font-mono text-xs font-bold text-primary">
                {booking.voucherCode}
              </Badge>
            </div>
          )}
          <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-2.5">
            <span className="text-muted-foreground">Giá gốc ({booking.seatCount} vé)</span>
            <span className="font-semibold text-foreground">{formatVnd(booking.amount)}</span>
          </div>
          {booking.discountAmount !== '0' && (
            <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-2.5 text-emerald-600 dark:text-emerald-400">
              <span>Giảm giá voucher</span>
              <span className="font-bold">-{formatVnd(booking.discountAmount)}</span>
            </div>
          )}
          <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-2.5">
            <span className="text-muted-foreground">Thực trả</span>
            <span className="text-base font-extrabold text-primary">
              {formatVnd(booking.finalAmount)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-2.5">
            <span className="text-muted-foreground">Thời gian đặt</span>
            <span className="font-medium text-foreground">{formatDateTime(booking.bookedAt)}</span>
          </div>
        </div>

        {notice && (
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs font-medium text-amber-700 dark:text-amber-300">
            {notice}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          {isPending && onResumePay && (
            <Button type="button" onClick={onResumePay} className="gap-2">
              <ShieldCheck className="h-4 w-4" />
              <span>Nhập PIN thanh toán</span>
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onReset} className="gap-2">
            {isPending ? <RefreshCw className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
            <span>Đặt vé khác</span>
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
