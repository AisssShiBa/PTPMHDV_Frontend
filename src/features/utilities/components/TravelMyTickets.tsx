import { useState } from 'react'
import { Bus, Film, Ticket, Train } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { QueryBoundary } from '@/components/common/QueryBoundary'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDateTime, formatVnd } from '@/lib/format'
import { useTravelBookings } from '../queries'
import type { TravelBookingStatus, TravelBookingView, TravelKind } from '../types'

const KIND_FILTERS: Array<{ value: TravelKind | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'TRAIN', label: 'Tàu hỏa' },
  { value: 'BUS', label: 'Xe buýt' },
  { value: 'MOVIE', label: 'Xem phim' }
]

const STATUS_LABEL: Record<TravelBookingStatus, { text: string; className: string }> = {
  CONFIRMED: { text: 'Đã xuất vé', className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' },
  PENDING_PAYMENT: { text: 'Chờ thanh toán', className: 'bg-amber-500/15 text-amber-700 dark:text-amber-400' },
  FAILED: { text: 'Thất bại', className: 'bg-destructive/15 text-destructive' },
  EXPIRED: { text: 'Hết hạn', className: 'bg-muted text-muted-foreground' },
  REFUNDED: { text: 'Đã hoàn tiền', className: 'bg-sky-500/15 text-sky-700 dark:text-sky-400' }
}

function KindIcon({ kind }: { kind: TravelKind }) {
  if (kind === 'TRAIN') return <Train className="h-4 w-4 text-primary" />
  if (kind === 'MOVIE') return <Film className="h-4 w-4 text-primary" />
  return <Bus className="h-4 w-4 text-primary" />
}

export function TravelMyTickets() {
  const [filterKind, setFilterKind] = useState<TravelKind | 'ALL'>('ALL')
  const bookingsQuery = useTravelBookings(filterKind === 'ALL' ? undefined : filterKind)

  return (
    <Card className="border-border shadow-sm">
      <CardHeader className="flex flex-col gap-3 border-b border-border/60 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="flex items-center gap-2 text-base">
          <Ticket className="h-4 w-4 text-primary" />
          <span>Vé của tôi (mô phỏng)</span>
        </CardTitle>
        <div className="flex flex-wrap gap-1.5">
          {KIND_FILTERS.map((f) => {
            const active = filterKind === f.value
            return (
              <button
                key={f.value}
                type="button"
                onClick={() => setFilterKind(f.value)}
                className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                {f.label}
              </button>
            )
          })}
        </div>
      </CardHeader>

      <CardContent className="pt-4">
        <QueryBoundary
          query={bookingsQuery}
          isEmpty={(items) => items.length === 0}
          emptyFallback={
            <EmptyState
              title="Chưa có vé nào được đặt"
              description="Các vé tàu hỏa, xe buýt và xem phim bạn đặt thành công sẽ hiển thị tại đây."
            />
          }
        >
          {(items: TravelBookingView[]) => (
            <div className="space-y-3">
              {items.map((item) => {
                const statusInfo = STATUS_LABEL[item.status]
                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <KindIcon kind={item.kind} />
                        <span className="font-mono text-xs font-bold text-primary">
                          {item.bookingCode}
                        </span>
                        <Badge className={`border-none text-[10px] font-semibold ${statusInfo.className}`}>
                          {statusInfo.text}
                        </Badge>
                        {item.voucherCode && (
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {item.voucherCode}
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-foreground">{item.operator}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.from} → {item.to} • {item.departDate} ({item.departTime}) •{' '}
                        {item.seatCount} vé
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-extrabold text-primary">
                        {formatVnd(item.finalAmount)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatDateTime(item.bookedAt)}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </QueryBoundary>
      </CardContent>
    </Card>
  )
}
