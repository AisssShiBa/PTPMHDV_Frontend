import { useState } from 'react'
import { Armchair, Loader2, Train } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { SeatLayoutType, TravelKind } from '../types'

interface TravelSeatMapProps {
  kind: TravelKind
  seatLayout: SeatLayoutType
  occupiedSeats: string[]
  selectedSeats: string[]
  loading?: boolean
  disabled?: boolean
  maxSeats?: number
  onToggleSeat: (seatCode: string) => void
}

const LOWER_DECK_ROWS: Array<Array<string | null>> = [
  ['A01', null, 'A02'],
  ['A03', 'A04', 'A05'],
  ['A06', 'A07', 'A08'],
  ['A09', 'A10', 'A11'],
  ['A12', 'A13', 'A14'],
  ['A15', 'A16', 'A17']
]

const UPPER_DECK_ROWS: Array<Array<string | null>> = [
  ['B01', null, 'B02'],
  ['B03', 'B04', 'B05'],
  ['B06', 'B07', 'B08'],
  ['B09', 'B10', 'B11'],
  ['B12', 'B13', 'B14'],
  ['B15', 'B16', 'B17']
]

const CINEMA_ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'] as const
const CINEMA_COLS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const

const TRAIN_COACHES = [
  { id: 'T1', prefix: 'A', label: 'Toa 1: Ngồi mềm điều hòa' },
  { id: 'T2', prefix: 'B', label: 'Toa 2: Ngồi mềm điều hòa' },
  { id: 'T3', prefix: 'C', label: 'Toa 3: Giường nằm khoang 6' },
  { id: 'T4', prefix: 'D', label: 'Toa 4: Giường nằm khoang 4' }
] as const

function seatButtonClass(isOccupied: boolean, isSelected: boolean): string {
  if (isOccupied) {
    return 'cursor-not-allowed border-border bg-muted text-muted-foreground opacity-60'
  }
  if (isSelected) {
    return 'cursor-pointer border-primary bg-primary text-primary-foreground shadow-sm'
  }
  return 'cursor-pointer border-primary/40 bg-primary/10 text-primary hover:bg-primary/20'
}

export function TravelSeatMap({
  kind,
  seatLayout,
  occupiedSeats,
  selectedSeats,
  loading,
  disabled,
  maxSeats = 4,
  onToggleSeat
}: TravelSeatMapProps) {
  const [selectedCoachIdx, setSelectedCoachIdx] = useState(0)
  const occupiedSet = new Set(occupiedSeats)
  const selectedSet = new Set(selectedSeats)

  const renderLegend = () => (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3 text-xs">
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <span className="inline-block h-3.5 w-3.5 rounded border border-primary/40 bg-primary/10" />
          Ghế trống
        </span>
        <span className="flex items-center gap-1.5 text-foreground font-medium">
          <span className="inline-block h-3.5 w-3.5 rounded border border-primary bg-primary" />
          Đang chọn
        </span>
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <span className="inline-block h-3.5 w-3.5 rounded border border-border bg-muted" />
          Đã đặt
        </span>
      </div>
      <span className="text-[11px] text-muted-foreground">
        Tối đa {maxSeats} ghế / lần đặt
      </span>
    </div>
  )

  if (loading) {
    return (
      <div className="flex min-h-[180px] items-center justify-center rounded-xl border border-border bg-muted/20 p-6">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Đang tải sơ đồ ghế trống…</span>
        </div>
      </div>
    )
  }

  if (seatLayout === 'CINEMA_HALL' || kind === 'MOVIE') {
    return (
      <div className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-foreground">
            <Armchair className="h-4 w-4 text-primary" />
            <span>Chọn ghế rạp chiếu phim</span>
          </div>
          {selectedSeats.length > 0 && (
            <Badge variant="secondary" className="font-mono text-xs">
              Đã chọn: {selectedSeats.join(', ')}
            </Badge>
          )}
        </div>

        <div className="mx-auto max-w-md pt-1 text-center">
          <div className="mx-auto h-3 w-4/5 rounded-t-full border-t-4 border-primary/70" />
          <span className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
            Màn hình
          </span>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="mx-auto min-w-[380px] max-w-lg space-y-1.5">
            {CINEMA_ROWS.map((row) => {
              const isVipBand = row === 'E' || row === 'F' || row === 'G' || row === 'H'
              return (
                <div key={row} className="flex items-center gap-2">
                  <span className="w-4 shrink-0 text-center text-[11px] font-bold text-muted-foreground">
                    {row}
                  </span>
                  <div
                    className={`grid flex-1 grid-cols-10 gap-1 rounded-lg px-1 py-0.5 ${
                      isVipBand ? 'border border-primary/25 bg-primary/5' : ''
                    }`}
                  >
                    {CINEMA_COLS.map((col) => {
                      const code = `${row}${String(col).padStart(2, '0')}`
                      const isOccupied = occupiedSet.has(code)
                      const isSelected = selectedSet.has(code)
                      const limitReached = !isSelected && selectedSeats.length >= maxSeats
                      return (
                        <button
                          key={code}
                          type="button"
                          disabled={disabled || isOccupied || limitReached}
                          onClick={() => onToggleSeat(code)}
                          aria-label={`Ghế ${code}`}
                          aria-pressed={isSelected}
                          className={`h-7 rounded-md border text-[10px] font-bold transition-all ${seatButtonClass(
                            isOccupied,
                            isSelected
                          )} ${limitReached && !isOccupied ? 'opacity-50' : ''}`}
                        >
                          {code}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {renderLegend()}
      </div>
    )
  }

  if (seatLayout === 'TRAIN_COACH' || kind === 'TRAIN') {
    const coach = TRAIN_COACHES[selectedCoachIdx] ?? TRAIN_COACHES[0]
    const buildSeat = (num: number) => `${coach.prefix}${String(num).padStart(2, '0')}`
    const renderTrainSeat = (num: number) => {
      const code = buildSeat(num)
      const isOccupied = occupiedSet.has(code)
      const isSelected = selectedSet.has(code)
      const limitReached = !isSelected && selectedSeats.length >= maxSeats
      return (
        <button
          key={code}
          type="button"
          disabled={disabled || isOccupied || limitReached}
          onClick={() => onToggleSeat(code)}
          aria-label={`Ghế ${code}`}
          aria-pressed={isSelected}
          className={`flex h-9 w-full items-center justify-center rounded-md border text-[11px] font-bold transition-all ${seatButtonClass(
            isOccupied,
            isSelected
          )} ${limitReached && !isOccupied ? 'opacity-50' : ''}`}
        >
          {code}
        </button>
      )
    }

    const leftRows = [
      [1, 3, 5, 7, 9, 11],
      [2, 4, 6, 8, 10, 12],
      [13, 15, 17, 19, 21, 23],
      [14, 16, 18, 20, 22, 24]
    ]
    const rightRows = [
      [25, 27, 29, 31, 33, 35],
      [26, 28, 30, 32, 34, 36],
      [37, 39, 41, 43, 45, 47],
      [38, 40, 42, 44, 46, 48]
    ]

    return (
      <div className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-foreground">
            <Train className="h-4 w-4 text-primary" />
            <span>Chọn toa &amp; chỗ ngồi tàu hỏa</span>
          </div>
          {selectedSeats.length > 0 && (
            <Badge variant="secondary" className="font-mono text-xs">
              Đã chọn: {selectedSeats.join(', ')}
            </Badge>
          )}
        </div>

        {/* Thanh chọn Toa tàu + Đầu tàu */}
        <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
          {TRAIN_COACHES.map((item, idx) => {
            const active = idx === selectedCoachIdx
            return (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => setSelectedCoachIdx(idx)}
                className={`min-w-[140px] flex-1 cursor-pointer rounded-xl border-2 px-3 py-2 text-left transition-all ${
                  active
                    ? 'border-primary bg-primary/10 text-primary shadow-xs'
                    : 'border-border bg-muted/20 text-foreground hover:bg-muted/50'
                }`}
              >
                <div className="text-xs font-bold">{item.label}</div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">
                  Ký hiệu: {item.prefix}01–{item.prefix}48
                </div>
              </button>
            )
          })}
          <div className="flex shrink-0 items-center justify-center rounded-xl border border-border bg-muted/30 px-3 text-muted-foreground">
            <Train className="h-5 w-5" />
          </div>
        </div>

        <div className="text-center text-xs font-bold text-foreground">{coach.label}</div>

        {/* Sơ đồ Toa tàu nằm ngang có Bàn ở giữa */}
        <div className="overflow-x-auto pb-1">
          <div className="min-w-[540px] space-y-3 rounded-xl border border-border/80 bg-muted/20 p-3.5">
            {[0, 1].map((half) => (
              <div key={half} className="grid grid-cols-13 items-center gap-1.5">
                <div className="col-span-6 space-y-1.5">
                  {leftRows.slice(half * 2, half * 2 + 2).map((row, rIdx) => (
                    <div key={rIdx} className="grid grid-cols-6 gap-1.5">
                      {row.map((num) => renderTrainSeat(num))}
                    </div>
                  ))}
                </div>
                <div className="col-span-1 flex h-full min-h-[76px] items-center justify-center rounded-lg border border-border bg-card text-[11px] font-semibold text-muted-foreground [writing-mode:vertical-rl]">
                  Bàn
                </div>
                <div className="col-span-6 space-y-1.5">
                  {rightRows.slice(half * 2, half * 2 + 2).map((row, rIdx) => (
                    <div key={rIdx} className="grid grid-cols-6 gap-1.5">
                      {row.map((num) => renderTrainSeat(num))}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {renderLegend()}
      </div>
    )
  }

  const leftTitle = 'Tầng dưới'
  const rightTitle = 'Tầng trên'

  const renderDeck = (title: string, rows: Array<Array<string | null>>) => (
    <div className="space-y-2.5 rounded-xl border border-border/80 bg-muted/20 p-3.5">
      <div className="text-center text-xs font-bold text-foreground">{title}</div>
      <div className="space-y-2">
        {rows.map((row, rowIdx) => (
          <div key={rowIdx} className="grid grid-cols-3 gap-2">
            {row.map((code, colIdx) => {
              if (!code) return <div key={`empty-${rowIdx}-${colIdx}`} />
              const isOccupied = occupiedSet.has(code)
              const isSelected = selectedSet.has(code)
              const limitReached = !isSelected && selectedSeats.length >= maxSeats
              return (
                <button
                  key={code}
                  type="button"
                  disabled={disabled || isOccupied || limitReached}
                  onClick={() => onToggleSeat(code)}
                  aria-label={`Ghế ${code}`}
                  aria-pressed={isSelected}
                  className={`relative flex h-10 items-center justify-center rounded-lg border text-xs font-bold transition-all ${seatButtonClass(
                    isOccupied,
                    isSelected
                  )} ${limitReached && !isOccupied ? 'opacity-50' : ''}`}
                >
                  {code}
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-foreground">
          <Armchair className="h-4 w-4 text-primary" />
          <span>Chọn ghế xe</span>
        </div>
        {selectedSeats.length > 0 && (
          <Badge variant="secondary" className="font-mono text-xs">
            Đã chọn: {selectedSeats.join(', ')}
          </Badge>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {renderDeck(leftTitle, LOWER_DECK_ROWS)}
        {renderDeck(rightTitle, UPPER_DECK_ROWS)}
      </div>

      {renderLegend()}
    </div>
  )
}
