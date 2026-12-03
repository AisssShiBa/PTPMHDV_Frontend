import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { ArrowDown, ArrowUpRight, Clock3, RefreshCw, Search, X } from 'lucide-react-native'
import { Button } from '../../components/Button'
import { Screen } from '../../components/Screen'
import { ScreenHeader } from '../../components/ScreenHeader'
import type { ScaffoldStatus } from '../../lib/featureScaffold'
import { colors, radii, spacing, typography } from '../../theme/tokens'

export type WalletHistoryFilter = 'all' | 'in' | 'out' | 'pending'
export type WalletHistoryItem = {
  id: string
  title: string
  detail: string
  amountLabel?: string
  flow: 'in' | 'out' | 'none'
  statusLabel: string
  statusTone: 'success' | 'warning' | 'error' | 'neutral'
  note?: string
}
export type WalletHistoryGroup = {
  id: string
  title: string
  dateLabel?: string
  items: readonly WalletHistoryItem[]
}
export type WalletHistoryProps = {
  groups: readonly WalletHistoryGroup[]
  status: ScaffoldStatus | 'no-results'
  query: string
  filter: WalletHistoryFilter
  pendingAvailable?: boolean
  preview?: boolean
  hasMore?: boolean
  loadingMore?: boolean
  errorMessage?: string
  loadMoreError?: string
  searchLimitedToLoaded?: boolean
  onQueryChange?: (query: string) => void
  onFilterChange?: (filter: WalletHistoryFilter) => void
  onResetFilters?: () => void
  onRefresh?: () => void
  onLoadMore?: () => void
  onItemPress?: (id: string) => void
  onBack?: () => void
  onInspect?: () => void
}

const filters: readonly { value: WalletHistoryFilter; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'in', label: 'Tiền vào' },
  { value: 'out', label: 'Tiền ra' },
  { value: 'pending', label: 'Đang xử lý / Giữ tiền' },
]

// Presentation only: fixtures and the owning hook supply all transaction data.
export function WalletHistory(props: WalletHistoryProps) {
  const { preview = true, onRefresh, status } = props
  const loading = status === 'loading'
  const showLoadMore = (status === 'success' || status === 'no-results') && Boolean(props.hasMore)

  return (
    <Screen
      testID="wallet-history"
      avoidKeyboard={false}
      header={
        <ScreenHeader
          title="Lịch sử giao dịch"
          centered={false}
          badge={preview}
          onBack={props.onBack}
          onInspect={props.onInspect}
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Tải lại lịch sử"
              disabled={!onRefresh || loading}
              onPress={onRefresh}
              style={styles.refresh}
            >
              <RefreshCw size={18} color={colors.text} />
            </Pressable>
          }
        />
      }
    >
      <HistoryFilters {...props} />
      <HistoryContent {...props} />
      {showLoadMore ? (
        <View style={styles.loadMoreSection}>
          {props.loadMoreError ? (
            <Text accessibilityRole="alert" style={styles.loadMoreError}>
              {props.loadMoreError}
            </Text>
          ) : null}
          <Button
            label="Xem thêm"
            variant="secondary"
            loading={props.loadingMore}
            loadingLabel="Đang tải thêm…"
            disabled={!props.onLoadMore}
            onPress={props.onLoadMore}
          />
        </View>
      ) : null}
    </Screen>
  )
}

function HistoryFilters({
  query,
  filter,
  onQueryChange,
  onFilterChange,
  pendingAvailable = false,
  searchLimitedToLoaded = false,
}: WalletHistoryProps) {
  return (
    <View style={styles.filters}>
      <View style={styles.search}>
        <Search size={18} color={colors.textMuted} />
        <TextInput
          accessibilityLabel="Tìm giao dịch"
          placeholder="Tìm kiếm theo ghi chú, mã GD…"
          placeholderTextColor={colors.textMuted}
          value={query}
          onChangeText={onQueryChange}
          editable={Boolean(onQueryChange)}
          style={styles.searchInput}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />
        {query ? (
          <Pressable accessibilityLabel="Xóa từ khóa" onPress={() => onQueryChange?.('')}>
            <X size={16} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      {searchLimitedToLoaded ? (
        <Text style={styles.muted}>Tìm trong các giao dịch đã tải</Text>
      ) : null}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.filterRow}
      >
        {filters.map((option) => {
          const disabled = !onFilterChange || (option.value === 'pending' && !pendingAvailable)
          const selected = filter === option.value
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled }}
              accessibilityHint={
                option.value === 'pending' && !pendingAvailable
                  ? 'Chưa có nguồn dữ liệu giao dịch đang chờ'
                  : undefined
              }
              disabled={disabled}
              onPress={() => onFilterChange?.(option.value)}
              style={({ pressed }) => [
                styles.filter,
                selected && styles.selectedFilter,
                disabled && styles.disabled,
                pressed && styles.pressed,
              ]}
            >
              <Text style={selected ? styles.selectedLabel : styles.filterLabel}>{option.label}</Text>
            </Pressable>
          )
        })}
      </ScrollView>
    </View>
  )
}

function HistoryContent({
  status,
  groups,
  errorMessage,
  onRefresh,
  onResetFilters,
  onItemPress,
}: WalletHistoryProps) {
  if (status === 'loading') return <HistorySkeleton />
  if (status === 'error') {
    return (
      <View style={styles.stateCard}>
        <Text accessibilityRole="alert" style={styles.errorText}>
          Không thể tải lịch sử giao dịch.
        </Text>
        <Text style={styles.muted}>
          {errorMessage || 'Kiểm tra kết nối và thử tải lại lịch sử.'}
        </Text>
        <Button label="Thử lại" disabled={!onRefresh} onPress={onRefresh} />
      </View>
    )
  }
  if (status === 'no-results') {
    return (
      <View style={styles.stateCard}>
        <Text style={styles.itemTitle}>Không tìm thấy giao dịch phù hợp</Text>
        <Text style={styles.muted}>Thử từ khóa khác hoặc đặt lại bộ lọc.</Text>
        <Button
          label="Đặt lại bộ lọc"
          variant="secondary"
          disabled={!onResetFilters}
          onPress={onResetFilters}
        />
      </View>
    )
  }
  if (status === 'empty' || !groups.some((group) => group.items.length > 0)) {
    return (
      <View style={styles.stateCard}>
        <Text style={styles.itemTitle}>Chưa có giao dịch</Text>
        <Text style={styles.muted}>Các giao dịch của ví sẽ xuất hiện tại đây.</Text>
      </View>
    )
  }
  return (
    <View style={styles.groups}>
      {groups
        .filter((group) => group.items.length > 0)
        .map((group) => (
          <View key={group.id} style={styles.group}>
            <View style={styles.groupHeading}>
              <Text accessibilityRole="header" style={styles.groupTitle}>
                {group.title}
              </Text>
              {group.dateLabel ? <Text style={styles.muted}>{group.dateLabel}</Text> : null}
            </View>
            <View style={styles.list}>
              {group.items.map((item, index) => (
                <TransactionRow
                  key={item.id}
                  item={item}
                  isLast={index === group.items.length - 1}
                  onPress={onItemPress}
                />
              ))}
            </View>
          </View>
        ))}
    </View>
  )
}

function TransactionRow({
  item,
  isLast,
  onPress,
}: {
  item: WalletHistoryItem
  isLast: boolean
  onPress?: (id: string) => void
}) {
  const incoming = item.flow === 'in'
  const isWarning = item.statusTone === 'warning'
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={() => onPress?.(item.id)}
      style={({ pressed }) => [
        styles.transaction,
        isLast && styles.transactionLast,
        isWarning && styles.pendingRow,
        pressed && styles.pressed,
      ]}
    >
      <View
        accessible={false}
        style={[
          styles.icon,
          incoming && styles.incomingIcon,
          isWarning && styles.warningIcon,
        ]}
      >
        {isWarning ? (
          <Clock3 size={20} color={colors.warning} />
        ) : incoming ? (
          <ArrowDown size={20} color={colors.incoming} />
        ) : (
          <ArrowUpRight size={20} color={colors.outgoing} />
        )}
      </View>
      <View style={styles.transactionBody}>
        <Text style={styles.itemTitle}>{item.title}</Text>
        <Text style={styles.muted}>{item.detail}</Text>
        {item.note ? (
          <Text style={[styles.note, isWarning && styles.warningNote]}>{item.note}</Text>
        ) : null}
      </View>
      <View style={styles.transactionEnd}>
        {item.amountLabel ? (
          <Text style={[styles.amount, incoming && styles.incoming]}>{item.amountLabel}</Text>
        ) : null}
        <Text style={[styles.status, styles[item.statusTone]]}>{item.statusLabel}</Text>
      </View>
    </Pressable>
  )
}

function HistorySkeleton() {
  return (
    <View
      accessible
      accessibilityLabel="Đang tải lịch sử giao dịch"
      accessibilityState={{ busy: true }}
      style={styles.list}
    >
      {[0, 1, 2].map((index) => (
        <View key={index} style={styles.skeletonRow}>
          <View style={styles.skeletonIcon} />
          <View style={styles.transactionBody}>
            <View style={styles.skeletonTitle} />
            <View style={styles.skeletonDetail} />
          </View>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  refresh: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  search: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    height: 46,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  searchInput: { ...typography.label, color: colors.text, flex: 1, minWidth: 0, height: 44 },
  muted: { ...typography.caption, color: colors.textMuted },
  filters: { gap: spacing.md },
  filterRow: { gap: spacing.sm },
  filter: {
    minHeight: 36,
    paddingHorizontal: 14,
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.pill,
  },
  selectedFilter: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterLabel: { ...typography.label, color: colors.textMuted },
  selectedLabel: { ...typography.label, fontFamily: 'BeVietnamPro-SemiBold', color: colors.primaryForeground },
  groups: { gap: spacing.lg },
  group: { gap: spacing.sm },
  groupHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: 2,
  },
  groupTitle: {
    ...typography.caption,
    fontFamily: 'BeVietnamPro-SemiBold',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  list: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.card,
    overflow: 'hidden',
  },
  transaction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    minHeight: 80,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  transactionLast: { borderBottomWidth: 0 },
  pendingRow: { backgroundColor: colors.warningBackground },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  incomingIcon: { backgroundColor: colors.successBackground },
  warningIcon: { backgroundColor: colors.warningBackground },
  transactionBody: { flex: 1, minWidth: 120, gap: 2 },
  itemTitle: { ...typography.label, fontFamily: 'BeVietnamPro-SemiBold', color: colors.text },
  note: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  warningNote: { color: colors.warning },
  transactionEnd: { alignItems: 'flex-end', gap: 6, flexShrink: 1, maxWidth: '100%' },
  amount: {
    ...typography.label,
    fontFamily: 'BeVietnamPro-Bold',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  incoming: { color: colors.incoming },
  status: {
    ...typography.caption,
    fontFamily: 'BeVietnamPro-SemiBold',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  success: { color: colors.success, backgroundColor: colors.successBackground },
  warning: { color: colors.warning, backgroundColor: colors.warningBackground },
  error: { color: colors.error, backgroundColor: colors.errorBackground },
  errorText: { ...typography.label, color: colors.error },
  neutral: { color: colors.textMuted, backgroundColor: colors.background },
  loadMoreSection: { gap: spacing.sm },
  loadMoreError: { ...typography.caption, color: colors.error, textAlign: 'center' },
  stateCard: {
    minHeight: 220,
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
  },
  skeletonRow: {
    minHeight: 104,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  skeletonIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: colors.disabled,
  },
  skeletonTitle: {
    width: '80%',
    height: 20,
    borderRadius: radii.small,
    backgroundColor: colors.disabled,
  },
  skeletonDetail: {
    width: '60%',
    height: 14,
    borderRadius: radii.small,
    backgroundColor: colors.disabled,
  },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.75 },
})
