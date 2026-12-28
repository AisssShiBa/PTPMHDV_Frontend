import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { Gift, Tag, Ticket } from 'lucide-react-native'
import { Button } from '../../components/Button'
import { Screen } from '../../components/Screen'
import { ScreenHeader } from '../../components/ScreenHeader'
import { formatVnd } from '../../lib/money'
import { colors, radii, sizes, spacing, typography } from '../../theme/tokens'
import {
  claimVoucher,
  formatApplicableTypes,
  formatVoucherBenefit,
  formatVoucherDate,
  getAvailableVouchers,
  getMyVouchers,
  voucherErrorMessage,
} from './voucher.adapter'
import type { AvailableVoucher, UserVoucher } from './voucher.types'

export type VouchersView = 'list'

export function VouchersScreen({ onBack }: { onBack?: () => void }) {
  const [tab, setTab] = useState<'available' | 'mine'>('available')
  const [available, setAvailable] = useState<AvailableVoucher[]>([])
  const [mine, setMine] = useState<UserVoucher[]>([])
  const [loading, setLoading] = useState(true)
  const [claimingCode, setClaimingCode] = useState<string | null>(null)
  const [manualCode, setManualCode] = useState('')
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [availList, myList] = await Promise.all([getAvailableVouchers(), getMyVouchers()])
      setAvailable(availList)
      setMine(myList)
    } catch (caught) {
      setError(voucherErrorMessage(caught))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => loadAll())
  }, [loadAll])

  const handleClaim = useCallback(async (rawCode: string) => {
    const code = rawCode.trim().toUpperCase()
    if (!code || claimingCode) return
    setClaimingCode(code)
    setError('')
    setFeedback('')
    try {
      await claimVoucher(code)
      setManualCode('')
      setFeedback(`Đã lưu mã ưu đãi ${code} vào ví voucher của bạn.`)
      await loadAll()
    } catch (caught) {
      setError(voucherErrorMessage(caught))
    } finally {
      setClaimingCode(null)
    }
  }, [claimingCode, loadAll])

  return (
    <Screen
      header={<ScreenHeader title="Kho Voucher & Ưu đãi" onBack={onBack} centered={Boolean(onBack)} />}
      contentContainerStyle={styles.content}
      testID="vouchers-screen-live"
    >
      <View style={styles.tabs}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: tab === 'available' }}
          onPress={() => setTab('available')}
          style={[styles.tab, tab === 'available' && styles.activeTab]}
        >
          <Gift size={16} color={tab === 'available' ? colors.primary : colors.textMuted} />
          <Text style={tab === 'available' ? styles.activeTabText : styles.tabText}>
            Kho ưu đãi ({available.length})
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: tab === 'mine' }}
          onPress={() => setTab('mine')}
          style={[styles.tab, tab === 'mine' && styles.activeTab]}
        >
          <Ticket size={16} color={tab === 'mine' ? colors.primary : colors.textMuted} />
          <Text style={tab === 'mine' ? styles.activeTabText : styles.tabText}>
            Của tôi ({mine.length})
          </Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Nhập mã voucher</Text>
        <View style={styles.codeRow}>
          <View style={styles.inputWrap}>
            <Tag size={16} color={colors.textMuted} />
            <TextInput
              value={manualCode}
              onChangeText={(v) => { setManualCode(v.toUpperCase()); setError(''); setFeedback('') }}
              placeholder="Ví dụ: GIAM20K"
              autoCapitalize="characters"
              style={styles.textInput}
              editable={!claimingCode}
            />
          </View>
          <Button
            label="Lưu mã"
            variant="secondary"
            loading={claimingCode === manualCode.trim().toUpperCase() && Boolean(manualCode.trim())}
            disabled={!manualCode.trim() || Boolean(claimingCode)}
            onPress={() => void handleClaim(manualCode)}
          />
        </View>
        {feedback ? <Text style={styles.success}>{feedback}</Text> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.muted}>Đang tải danh sách ưu đãi…</Text>
        </View>
      ) : tab === 'available' ? (
        available.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.muted}>Hiện chưa có chương trình ưu đãi nào đang mở.</Text>
          </View>
        ) : (
          available.map((item) => {
            const canClaim = item.remainingQuota > 0 && item.claimedCountByMe < item.perUserLimit
            return (
              <View key={item.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <View style={styles.codeBadge}>
                    <Text style={styles.codeBadgeText}>{item.code}</Text>
                  </View>
                  <Text style={styles.caption}>Còn {item.remainingQuota} lượt</Text>
                </View>
                <Text style={styles.voucherTitle}>{item.title}</Text>
                <Text style={styles.benefit}>{formatVoucherBenefit(item)}</Text>
                <Text style={styles.caption}>
                  Đơn tối thiểu: {formatVnd(item.minOrderAmount.replace(/\.00$/, ''))} · HSD: {formatVoucherDate(item.endAt)}
                </Text>
                <Text style={styles.caption}>Áp dụng: {formatApplicableTypes(item.applicableTypes)}</Text>
                <Button
                  label={item.isClaimedByMe && !canClaim ? 'Đã lưu' : item.remainingQuota <= 0 ? 'Đã hết lượt' : 'Lưu ưu đãi'}
                  variant={canClaim ? 'primary' : 'secondary'}
                  loading={claimingCode === item.code}
                  disabled={!canClaim || Boolean(claimingCode)}
                  onPress={() => void handleClaim(item.code)}
                />
              </View>
            )
          })
        )
      ) : mine.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>Bạn chưa lưu mã ưu đãi nào. Hãy qua tab Kho ưu đãi để lưu nhé.</Text>
        </View>
      ) : (
        mine.map((item) => (
          <View key={item.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.codeBadge}>
                <Text style={styles.codeBadgeText}>{item.voucher.code}</Text>
              </View>
              <Text style={statusStyle(item.status)}>{statusLabel(item.status)}</Text>
            </View>
            <Text style={styles.voucherTitle}>{item.voucher.title}</Text>
            <Text style={styles.benefit}>{formatVoucherBenefit(item.voucher)}</Text>
            <Text style={styles.caption}>
              Đơn tối thiểu: {formatVnd(item.voucher.minOrderAmount.replace(/\.00$/, ''))} · HSD: {formatVoucherDate(item.voucher.endAt)}
            </Text>
            <Text style={styles.caption}>Áp dụng: {formatApplicableTypes(item.voucher.applicableTypes)}</Text>
          </View>
        ))
      )}

      <Text style={styles.disclaimer}>
        FinVault là đồ án học tập mô phỏng ví điện tử, không phải dịch vụ tài chính thật.
      </Text>
    </Screen>
  )
}

function statusLabel(status: UserVoucher['status']): string {
  switch (status) {
    case 'CLAIMED':
      return 'Có thể dùng'
    case 'RESERVED':
      return 'Đang giữ chỗ'
    case 'USED':
      return 'Đã sử dụng'
    case 'EXPIRED':
      return 'Hết hạn'
  }
}

function statusStyle(status: UserVoucher['status']) {
  if (status === 'CLAIMED') return styles.statusActive
  if (status === 'RESERVED') return styles.statusPending
  return styles.statusMuted
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: spacing.md },
  tabs: {
    flexDirection: 'row',
    padding: spacing.xs,
    backgroundColor: colors.surface,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tab: {
    flex: 1,
    minHeight: sizes.minimumTouchTarget,
    flexDirection: 'row',
    gap: spacing.xs,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radii.small,
  },
  activeTab: { backgroundColor: colors.primarySoft },
  activeTabText: { ...typography.label, color: colors.primary },
  tabText: { ...typography.label, color: colors.textMuted },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.lg,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: { ...typography.sectionTitle, color: colors.text },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  inputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: sizes.inputMinHeight,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radii.control,
    backgroundColor: colors.background,
  },
  textInput: { ...typography.body, flex: 1, color: colors.text },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  codeBadge: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.small,
  },
  codeBadgeText: { ...typography.caption, fontWeight: '700', color: colors.primary },
  voucherTitle: { ...typography.label, color: colors.text },
  benefit: { ...typography.label, color: colors.primary },
  caption: { ...typography.caption, color: colors.textMuted },
  muted: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
  centerBox: { paddingVertical: spacing.xl, alignItems: 'center', gap: spacing.sm },
  statusActive: { ...typography.caption, fontWeight: '600', color: colors.success },
  statusPending: { ...typography.caption, fontWeight: '600', color: colors.warning },
  statusMuted: { ...typography.caption, color: colors.textMuted },
  success: { ...typography.caption, color: colors.success },
  error: { ...typography.caption, color: colors.error },
  disclaimer: { ...typography.caption, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.sm },
})
