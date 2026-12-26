import { Bus, Calendar, Clock, Film, MapPin, Ticket, Train, Users } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { QueryBoundary } from '@/components/common/QueryBoundary'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatVnd } from '@/lib/format'
import type { TravelKind, TravelRoute } from '../types'

interface TravelBookingFormProps {
  kind: TravelKind
  onKindChange: (kind: TravelKind) => void
  routes: {
    data?: TravelRoute[]
    isLoading: boolean
    isError: boolean
    error: Error | null
    refetch: () => void
  }
  selectedRouteCode: string
  onSelectRoute: (route: TravelRoute) => void
  departDate: string
  onDepartDateChange: (value: string) => void
  passengerName: string
  onPassengerNameChange: (value: string) => void
  passengerPhone: string
  onPassengerPhoneChange: (value: string) => void
  seatCount: number
  onSeatCountChange: (count: number) => void
  disabled?: boolean
  error?: string | null
}

const KIND_OPTIONS: Array<{ value: TravelKind; label: string; icon: typeof Train }> = [
  { value: 'TRAIN', label: 'Vé tàu hỏa', icon: Train },
  { value: 'BUS', label: 'Vé xe buýt', icon: Bus },
  { value: 'MOVIE', label: 'Vé xem phim', icon: Film }
]

export function TravelBookingForm({
  kind,
  onKindChange,
  routes,
  selectedRouteCode,
  onSelectRoute,
  departDate,
  onDepartDateChange,
  passengerName,
  onPassengerNameChange,
  passengerPhone,
  onPassengerPhoneChange,
  seatCount,
  onSeatCountChange,
  disabled,
  error
}: TravelBookingFormProps) {
  const isMovie = kind === 'MOVIE'

  return (
    <Card className="border-border shadow-sm animate-in fade-in-50 duration-200">
      <CardHeader className="border-b border-border/60 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-primary" />
            <span>Đặt vé Tàu hỏa, Xe buýt & Xem phim</span>
          </CardTitle>
          <Badge variant="outline" className="text-xs font-semibold">
            Đặt vé mô phỏng
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 pt-4">
        <div className="grid grid-cols-3 gap-2">
          {KIND_OPTIONS.map((option) => {
            const Icon = option.icon
            const active = kind === option.value
            return (
              <button
                key={option.value}
                type="button"
                disabled={disabled}
                onClick={() => onKindChange(option.value)}
                className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 px-3 py-2.5 text-xs font-semibold transition-all sm:text-sm ${
                  active
                    ? 'border-primary bg-primary/10 text-primary shadow-xs'
                    : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
                } disabled:cursor-not-allowed disabled:opacity-60`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{option.label}</span>
              </button>
            )
          })}
        </div>

        <div className="space-y-2">
          <Label className="text-xs font-semibold text-foreground">
            {isMovie ? 'Chọn suất chiếu (mô phỏng)' : 'Chọn chuyến đi (mô phỏng)'}
          </Label>
          <QueryBoundary
            query={{
              data: routes.data,
              isLoading: routes.isLoading,
              isError: routes.isError,
              error: routes.error,
              refetch: routes.refetch
            }}
            isEmpty={(items) => items.length === 0}
            emptyFallback={
              <EmptyState
                title="Chưa có chuyến hoặc suất chiếu phù hợp"
                description="Vui lòng thử chọn loại vé khác."
              />
            }
          >
            {(items) => (
              <div className="grid grid-cols-1 gap-2.5">
                {items.map((route) => {
                  const selected = selectedRouteCode === route.routeCode
                  return (
                    <button
                      key={route.routeCode}
                      type="button"
                      disabled={disabled}
                      onClick={() => onSelectRoute(route)}
                      className={`flex w-full cursor-pointer flex-col gap-2 rounded-xl border-2 p-3.5 text-left transition-all sm:flex-row sm:items-center sm:justify-between ${
                        selected
                          ? 'border-primary bg-primary/10 shadow-xs'
                          : 'border-border bg-card hover:bg-muted/70'
                      } disabled:cursor-not-allowed disabled:opacity-60`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-foreground">{route.operator}</span>
                          <Badge variant="secondary" className="font-mono text-[10px]">
                            {route.routeCode}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-primary" />
                            {route.from} → {route.to}
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            {route.departTime} - {route.arriveTime}
                          </span>
                          <span className="flex items-center gap-1">
                            <Ticket className="h-3.5 w-3.5" />
                            {route.seatOrClass}
                          </span>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="text-sm font-extrabold text-primary">
                          {formatVnd(route.price)}
                        </div>
                        <div className="text-[11px] text-muted-foreground">/ vé</div>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </QueryBoundary>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="travelDepartDate" className="text-xs font-semibold text-foreground">
              {isMovie ? 'Ngày chiếu' : 'Ngày khởi hành'}
            </Label>
            <div className="relative">
              <Input
                id="travelDepartDate"
                type="date"
                value={departDate}
                onChange={(e) => onDepartDateChange(e.target.value)}
                disabled={disabled}
                className="h-11 pr-3 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="travelSeatCount" className="text-xs font-semibold text-foreground">
              Số lượng vé (1–4)
            </Label>
            <div className="relative flex items-center gap-2">
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSeatCountChange(n)}
                  className={`flex h-11 flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl border-2 text-xs font-bold transition-all ${
                    seatCount === n
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-card text-foreground hover:bg-muted'
                  } disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>{n}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="travelPassengerName" className="text-xs font-semibold text-foreground">
              {isMovie ? 'Họ tên người nhận vé' : 'Họ tên hành khách'}
            </Label>
            <Input
              id="travelPassengerName"
              value={passengerName}
              onChange={(e) => onPassengerNameChange(e.target.value)}
              placeholder="Ví dụ: Nguyễn Văn An"
              disabled={disabled}
              maxLength={120}
              className="h-11 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="travelPassengerPhone" className="text-xs font-semibold text-foreground">
              Số điện thoại liên hệ
            </Label>
            <Input
              id="travelPassengerPhone"
              value={passengerPhone}
              onChange={(e) => onPassengerPhoneChange(e.target.value.replace(/[^\d+]/g, ''))}
              placeholder="Ví dụ: 0912345678"
              inputMode="tel"
              disabled={disabled}
              maxLength={12}
              className="h-11 text-sm"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 text-xs text-muted-foreground">
          <Calendar className="h-4 w-4 shrink-0 text-primary" />
          <span>
            Đây là tính năng đặt vé mô phỏng phục vụ đồ án FinVault; mã vé điện tử được cấp ngay sau
            khi xác nhận thanh toán bằng mã PIN.
          </span>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/20 bg-destructive/10 p-2.5 text-xs font-medium text-destructive"
          >
            {error}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
