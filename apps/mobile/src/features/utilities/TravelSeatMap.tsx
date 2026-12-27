import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Armchair, Train } from 'lucide-react-native'
import { colors, radii, spacing, typography } from '../../theme/tokens'
import type { SeatLayoutType, TravelKind } from './types'

const LOWER_DECK_ROWS: Array<Array<string | null>> = [
  ['A01', null, 'A02'],
  ['A03', 'A04', 'A05'],
  ['A06', 'A07', 'A08'],
  ['A09', 'A10', 'A11'],
  ['A12', 'A13', 'A14'],
  ['A15', 'A16', 'A17'],
]

const UPPER_DECK_ROWS: Array<Array<string | null>> = [
  ['B01', null, 'B02'],
  ['B03', 'B04', 'B05'],
  ['B06', 'B07', 'B08'],
  ['B09', 'B10', 'B11'],
  ['B12', 'B13', 'B14'],
  ['B15', 'B16', 'B17'],
]

const CINEMA_ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'] as const
const CINEMA_COLS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const

const TRAIN_COACHES = [
  { id: 'T1', prefix: 'A', label: 'Toa 1 · Ngồi mềm' },
  { id: 'T2', prefix: 'B', label: 'Toa 2 · Ngồi mềm' },
  { id: 'T3', prefix: 'C', label: 'Toa 3 · Khoang 6' },
  { id: 'T4', prefix: 'D', label: 'Toa 4 · Khoang 4' },
] as const

export function TravelSeatMap({
  kind,
  seatLayout,
  occupiedSeats,
  selectedSeats,
  loading,
  disabled,
  maxSeats = 4,
  onToggleSeat,
}: {
  kind: TravelKind
  seatLayout: SeatLayoutType
  occupiedSeats: string[]
  selectedSeats: string[]
  loading?: boolean
  disabled?: boolean
  maxSeats?: number
  onToggleSeat: (seatCode: string) => void
}) {
  const [coachIdx, setCoachIdx] = useState(0)
  const [busDeck, setBusDeck] = useState<'lower' | 'upper'>('lower')
  const occupiedSet = new Set(occupiedSeats)
  const selectedSet = new Set(selectedSeats)

  if (loading) {
    return (
      <View style={styles.loadingBox}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.caption}>Đang tải sơ đồ ghế trống…</Text>
      </View>
    )
  }

  const renderSeat = (code: string, compact = false) => {
    const isOccupied = occupiedSet.has(code)
    const isSelected = selectedSet.has(code)
    const limitReached = !isSelected && selectedSeats.length >= maxSeats
    const seatDisabled = Boolean(disabled || isOccupied || limitReached)

    return (
      <Pressable
        key={code}
        accessibilityRole="button"
        accessibilityLabel={`Ghế ${code}`}
        accessibilityState={{ selected: isSelected, disabled: seatDisabled }}
        disabled={seatDisabled}
        onPress={() => onToggleSeat(code)}
        style={[
          compact ? styles.seatCompact : styles.seat,
          isOccupied
            ? styles.seatOccupied
            : isSelected
              ? styles.seatSelected
              : styles.seatAvailable,
          limitReached && !isOccupied && styles.seatDim,
        ]}
      >
        <Text
          style={[
            compact ? styles.seatTextCompact : styles.seatText,
            isSelected ? styles.seatTextSelected : isOccupied ? styles.seatTextOccupied : styles.seatTextAvailable,
          ]}
        >
          {code}
        </Text>
      </Pressable>
    )
  }

  const renderLegend = () => (
    <View style={styles.legend}>
      <View style={styles.legendItems}>
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, styles.seatAvailable]} />
          <Text style={styles.caption}>Trống</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, styles.seatSelected]} />
          <Text style={styles.caption}>Đang chọn</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, styles.seatOccupied]} />
          <Text style={styles.caption}>Đã đặt</Text>
        </View>
      </View>
      <Text style={styles.caption}>Tối đa {maxSeats} ghế</Text>
    </View>
  )

  if (seatLayout === 'CINEMA_HALL' || kind === 'MOVIE') {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Armchair size={16} color={colors.primary} />
            <Text style={styles.title}>Chọn ghế rạp chiếu phim</Text>
          </View>
          {selectedSeats.length > 0 ? <Text style={styles.selectedBadge}>{selectedSeats.join(', ')}</Text> : null}
        </View>
        <View style={styles.screenBar}>
          <Text style={styles.screenLabel}>MÀN HÌNH</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.cinemaGrid}>
            {CINEMA_ROWS.map((row) => (
              <View key={row} style={styles.cinemaRow}>
                <Text style={styles.rowLabel}>{row}</Text>
                {CINEMA_COLS.map((col) => renderSeat(`${row}${String(col).padStart(2, '0')}`, true))}
              </View>
            ))}
          </View>
        </ScrollView>
        {renderLegend()}
      </View>
    )
  }

  if (seatLayout === 'TRAIN_COACH' || kind === 'TRAIN') {
    const coach = TRAIN_COACHES[coachIdx] ?? TRAIN_COACHES[0]
    const seatNumbers = Array.from({ length: 48 }, (_, i) => i + 1)
    const rows: number[][] = []
    for (let i = 0; i < seatNumbers.length; i += 6) {
      rows.push(seatNumbers.slice(i, i + 6))
    }

    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Train size={16} color={colors.primary} />
            <Text style={styles.title}>Chọn toa &amp; ghế tàu hỏa</Text>
          </View>
          {selectedSeats.length > 0 ? <Text style={styles.selectedBadge}>{selectedSeats.join(', ')}</Text> : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.coachTabs}>
          {TRAIN_COACHES.map((item, idx) => {
            const active = idx === coachIdx
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                disabled={disabled}
                onPress={() => setCoachIdx(idx)}
                style={[styles.coachTab, active && styles.coachTabActive]}
              >
                <Text style={active ? styles.coachTabTextActive : styles.coachTabText}>{item.label}</Text>
              </Pressable>
            )
          })}
        </ScrollView>
        <View style={styles.trainGrid}>
          {rows.map((row, rIdx) => (
            <View key={rIdx} style={styles.seatRow}>
              {row.map((num) => renderSeat(`${coach.prefix}${String(num).padStart(2, '0')}`, true))}
            </View>
          ))}
        </View>
        {renderLegend()}
      </View>
    )
  }

  const deckRows = busDeck === 'lower' ? LOWER_DECK_ROWS : UPPER_DECK_ROWS
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Armchair size={16} color={colors.primary} />
          <Text style={styles.title}>Chọn giường / ghế xe buýt</Text>
        </View>
        {selectedSeats.length > 0 ? <Text style={styles.selectedBadge}>{selectedSeats.join(', ')}</Text> : null}
      </View>
      <View style={styles.deckTabs}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: busDeck === 'lower' }}
          disabled={disabled}
          onPress={() => setBusDeck('lower')}
          style={[styles.deckTab, busDeck === 'lower' && styles.coachTabActive]}
        >
          <Text style={busDeck === 'lower' ? styles.coachTabTextActive : styles.coachTabText}>Tầng dưới (A01–A17)</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: busDeck === 'upper' }}
          disabled={disabled}
          onPress={() => setBusDeck('upper')}
          style={[styles.deckTab, busDeck === 'upper' && styles.coachTabActive]}
        >
          <Text style={busDeck === 'upper' ? styles.coachTabTextActive : styles.coachTabText}>Tầng trên (B01–B17)</Text>
        </Pressable>
      </View>
      <View style={styles.busGrid}>
        {deckRows.map((row, rIdx) => (
          <View key={rIdx} style={styles.busRow}>
            {row.map((code, cIdx) =>
              code ? renderSeat(code) : <View key={`gap-${rIdx}-${cIdx}`} style={styles.busGap} />
            )}
          </View>
        ))}
      </View>
      {renderLegend()}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    padding: spacing.md,
    gap: spacing.md,
  },
  loadingBox: {
    minHeight: 120,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
  title: { ...typography.label, color: colors.text },
  selectedBadge: {
    ...typography.caption,
    fontWeight: '700',
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.small,
  },
  screenBar: {
    borderTopWidth: 3,
    borderTopColor: colors.primary,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 4,
    alignItems: 'center',
  },
  screenLabel: { ...typography.caption, fontSize: 10, letterSpacing: 2, color: colors.textMuted },
  cinemaGrid: { gap: 6 },
  cinemaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rowLabel: { width: 16, textAlign: 'center', ...typography.caption, fontWeight: '700', color: colors.textMuted },
  coachTabs: { gap: spacing.xs, paddingBottom: 2 },
  coachTab: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.small,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  coachTabActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  coachTabText: { ...typography.caption, color: colors.textMuted },
  coachTabTextActive: { ...typography.caption, fontWeight: '700', color: colors.primary },
  deckTabs: { flexDirection: 'row', gap: spacing.xs },
  deckTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.xs,
    borderRadius: radii.small,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  trainGrid: { gap: 6 },
  seatRow: { flexDirection: 'row', gap: 6 },
  busGrid: { gap: 8 },
  busRow: { flexDirection: 'row', gap: 8 },
  busGap: { flex: 1 },
  seat: {
    flex: 1,
    minHeight: 38,
    borderRadius: radii.small,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatCompact: {
    width: 34,
    height: 30,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatAvailable: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  seatSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  seatOccupied: { borderColor: colors.border, backgroundColor: colors.border },
  seatDim: { opacity: 0.45 },
  seatText: { ...typography.caption, fontWeight: '700' },
  seatTextCompact: { fontSize: 10, fontWeight: '700' },
  seatTextAvailable: { color: colors.primary },
  seatTextSelected: { color: colors.primaryForeground },
  seatTextOccupied: { color: colors.textMuted },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  legendItems: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendSwatch: { width: 12, height: 12, borderRadius: 3, borderWidth: 1 },
  caption: { ...typography.caption, color: colors.textMuted },
})
