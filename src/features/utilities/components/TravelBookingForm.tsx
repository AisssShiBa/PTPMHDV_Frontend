import { ArrowLeftRight, Bus, Calendar, Clock, Film, MapPin, Search, Ticket, Train } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { QueryBoundary } from '@/components/common/QueryBoundary'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatVnd } from '@/lib/format'
import type { TravelKind, TravelRoute } from '../types'
import { TravelSeatMap } from './TravelSeatMap'

interface TravelBookingFormProps {
  kind: TravelKind
  onKindChange: (kind: TravelKind) => void
  fromFilter: string
  toFilter: string
  onFromFilterChange: (value: string) => void
  onToFilterChange: (value: string) => void
  onSwapLocations: () => void
  onSearch: () => void
  routes: {
    data?: TravelRoute[]
    isLoading: boolean
    isError: boolean
    error: Error | null
    refetch: () => void
  }
  selectedRoute: TravelRoute | null
  onSelectRoute: (route: TravelRoute) => void
  occupiedSeats: string[]
  seatsLoading?: boolean
  selectedSeats: string[]
  onToggleSeat: (seatCode: string) => void
  departDate: string
  onDepartDateChange: (value: string) => void
  passengerName: string
  onPassengerNameChange: (value: string) => void
  passengerPhone: string
  onPassengerPhoneChange: (value: string) => void
  disabled?: boolean
  error?: string | null
}

const KIND_OPTIONS: Array<{ value: TravelKind; label: string; icon: typeof Train }> = [
  { value: 'BUS', label: 'Vé xe buýt', icon: Bus },
  { value: 'TRAIN', label: 'Vé tàu hỏa', icon: Train },
  { value: 'MOVIE', label: 'Vé xem phim', icon: Film }
]

const WEEKDAY_LABELS = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']

function weekdayLabel(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return ''
  const [y, m, d] = dateStr.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  if (Number.isNaN(date.getTime())) return ''
  return WEEKDAY_LABELS[date.getDay()] ?? ''
}

export function TravelBookingForm({
  kind,
  onKindChange,
  fromFilter,
  toFilter,
  onFromFilterChange,
  onToFilterChange,
  onSwapLocations,
  onSearch,
  routes,
  selectedRoute,
  onSelectRoute,
  occupiedSeats,
  seatsLoading,
  selectedSeats,
  onToggleSeat,
  departDate,
  onDepartDateChange,
  passengerName,
  onPassengerNameChange,
  passengerPhone,
  onPassengerPhoneChange,
  disabled,
  error
}: TravelBookingFormProps) {
  const isMovie = kind === 'MOVIE'
  const dayLabel = weekdayLabel(departDate)

  return (
    <Card className="border-border shadow-sm animate-in fade-in-50 duration-200">
      <CardHeader className="border-b border-border/60 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-primary" />
            <span>Đặt vé Xe buýt, Tàu hỏa &amp; Xem phim</span>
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

        {/* Bộ tìm kiếm theo mẫu Điểm đi <-> Điểm đến + Ngày đi */}
        <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-3.5">
          {!isMovie ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1 space-y-1">
                <Label htmlFor="travelFromFilter" className="text-xs font-semibold text-muted-foreground">
                  Điểm đi
                </Label>
                <Input
                  id="travelFromFilter"
                  value={fromFilter}
                  onChange={(e) => onFromFilterChange(e.target.value)}
                  placeholder="Ví dụ: Quảng Nam, TP.HCM"
                  disabled={disabled}
                  className="h-11 bg-card text-sm font-medium"
                />
              </div>

              <div className="flex shrink-0 justify-center sm:pb-0.5">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={disabled}
                  onClick={onSwapLocations}
                  aria-label="Đảo điểm đi và điểm đến"
                  className="h-10 w-10 rounded-full bg-card text-primary hover:bg-primary/10"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                </Button>
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <Label htmlFor="travelToFilter" className="text-xs font-semibold text-muted-foreground">
                  Điểm đến
                </Label>
                <Input
                  id="travelToFilter"
                  value={toFilter}
                  onChange={(e) => onToFilterChange(e.target.value)}
                  placeholder="Ví dụ: TP. Hồ Chí Minh"
                  disabled={disabled}
                  className="h-11 bg-card text-sm font-medium"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <Label htmlFor="travelFromFilter" className="text-xs font-semibold text-muted-foreground">
                Cụm rạp / Tên phim
              </Label>
              <Input
                id="travelFromFilter"
                value={fromFilter}
                onChange={(e) => onFromFilterChange(e.target.value)}
                placeholder="Ví dụ: Quận 1, Địa Đạo..."
                disabled={disabled}
                className="h-11 bg-card text-sm font-medium"
              />
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="w-full space-y-1 sm:max-w-[260px]">
              <Label htmlFor="travelDepartDate" className="text-xs font-semibold text-muted-foreground">
                {isMovie ? 'Ngày chiếu' : 'Ngày đi'} {dayLabel ? `(${dayLabel})` : ''}
              </Label>
              <Input
                id="travelDepartDate"
                type="date"
                value={departDate}
                onChange={(e) => onDepartDateChange(e.target.value)}
                disabled={disabled}
                className="h-11 bg-card text-sm font-medium"
              />
            </div>

            <Button
              type="button"
              variant="secondary"
              disabled={disabled}
              onClick={onSearch}
              className="h-11 gap-1.5 px-5 text-xs font-semibold"
            >
              <Search className="h-3.5 w-3.5" />
              <span>{isMovie ? 'Tìm suất chiếu' : 'Tìm chuyến phù hợp'}</span>
            </Button>
          </div>
        </div>

        {/* Danh sách chuyến phù hợp */}
        <div className="space-y-2">
          <Label className="text-xs font-semibold text-foreground">
            {isMovie ? '1. Chọn suất chiếu phù hợp' : '1. Chọn chuyến phù hợp'}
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
                title={isMovie ? 'Không tìm thấy suất chiếu phù hợp' : 'Không tìm thấy chuyến phù hợp'}
                description="Vui lòng thử đổi điểm đi, điểm đến hoặc xóa bộ lọc để xem tất cả chuyến khả dụng."
              />
            }
          >
            {(items) => (
              <div className="grid grid-cols-1 gap-2.5">
                {items.map((route) => {
                  const selected = selectedRoute?.routeCode === route.routeCode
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
                        <div className="text-[11px] text-muted-foreground">/ ghế</div>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </QueryBoundary>
        </div>

        {/* Bước 2: Sơ đồ chọn ghế khi đã chọn chuyến */}
        {selectedRoute && (
          <div className="space-y-2">
            <Label className="text-xs font-semibold text-foreground">
              2. Chọn vị trí ghế ngồi ({selectedSeats.length > 0 ? `${selectedSeats.length} ghế` : 'chưa chọn'})
            </Label>
            <TravelSeatMap
              kind={kind}
              seatLayout={selectedRoute.seatLayout}
              occupiedSeats={occupiedSeats}
              selectedSeats={selectedSeats}
              loading={seatsLoading}
              disabled={disabled}
              onToggleSeat={onToggleSeat}
            />
          </div>
        )}

        {/* Bước 3: Thông tin người đặt */}
        <div className="space-y-2">
          <Label className="text-xs font-semibold text-foreground">
            {selectedRoute ? '3. Thông tin người đặt vé' : '2. Thông tin người đặt vé'}
          </Label>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="travelPassengerName" className="text-xs font-medium text-muted-foreground">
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
              <Label htmlFor="travelPassengerPhone" className="text-xs font-medium text-muted-foreground">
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
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 text-xs text-muted-foreground">
          <Calendar className="h-4 w-4 shrink-0 text-primary" />
          <span>
            Tính năng đặt vé mô phỏng FinVault — ghế đã đặt sẽ tự động khóa theo chuyến và ngày đã chọn.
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
