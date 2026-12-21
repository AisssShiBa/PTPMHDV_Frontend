import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { Button } from '../../components/Button'
import { Screen } from '../../components/Screen'
import { ScreenHeader } from '../../components/ScreenHeader'
import { colors, radii, spacing, typography } from '../../theme/tokens'
import {
  mobileAdminApi,
  type AdminDashboardStats,
  type AdminKycItem,
  type AdminMerchantItem,
  type AdminTopupItem,
} from './admin.api'

export type AdminView = 'dashboard' | 'kyc' | 'merchants' | 'topups'

type Props = {
  view?: AdminView
  onBack?: () => void
}

const tabs: { key: AdminView; label: string }[] = [
  { key: 'dashboard', label: 'Tổng quan' },
  { key: 'kyc', label: 'KYC' },
  { key: 'merchants', label: 'Merchant' },
  { key: 'topups', label: 'Nạp tiền' },
]

export function AdminScreen({ view = 'dashboard', onBack }: Props) {
  const [activeTab, setActiveTab] = useState<AdminView>(view)
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [stats, setStats] = useState<AdminDashboardStats | null>(null)
  const [kycList, setKycList] = useState<AdminKycItem[]>([])
  const [merchantList, setMerchantList] = useState<AdminMerchantItem[]>([])
  const [topupList, setTopupList] = useState<AdminTopupItem[]>([])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      if (activeTab === 'dashboard') {
        setStats(await mobileAdminApi.getDashboardStats())
      } else if (activeTab === 'kyc') {
        const res = await mobileAdminApi.getKycList()
        setKycList(res.items)
      } else if (activeTab === 'merchants') {
        const res = await mobileAdminApi.getMerchantList()
        setMerchantList(res.items)
      } else if (activeTab === 'topups') {
        setTopupList(await mobileAdminApi.getTopups())
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể tải dữ liệu Admin')
    } finally {
      setLoading(false)
    }
  }, [activeTab])

  useEffect(() => {
    void load()
  }, [load])

  const handleReviewKyc = async (userId: string, status: 'APPROVED' | 'REJECTED') => {
    setBusyId(userId)
    setError(null)
    try {
      await mobileAdminApi.reviewKyc(
        userId,
        status,
        status === 'REJECTED' ? 'Hồ sơ chưa đạt yêu cầu' : undefined,
      )
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Thao tác KYC thất bại')
    } finally {
      setBusyId(null)
    }
  }

  const handleReviewMerchant = async (merchantId: string, status: 'APPROVED' | 'REJECTED') => {
    setBusyId(merchantId)
    setError(null)
    try {
      await mobileAdminApi.reviewMerchant(
        merchantId,
        status,
        status === 'REJECTED' ? 'Không đủ điều kiện' : undefined,
      )
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Thao tác Merchant thất bại')
    } finally {
      setBusyId(null)
    }
  }

  const handleTopupAction = async (id: string, action: 'approve' | 'reject') => {
    setBusyId(id)
    setError(null)
    try {
      if (action === 'approve') {
        await mobileAdminApi.approveTopup(id)
      } else {
        await mobileAdminApi.rejectTopup(id, 'Từ chối bởi Admin')
      }
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Thao tác Topup thất bại')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Screen header={<ScreenHeader title="Quản trị Admin" onBack={onBack} badge={false} />}>
      <View style={styles.tabRow}>
        {tabs.map((t) => {
          const selected = activeTab === t.key
          return (
            <Pressable
              key={t.key}
              accessibilityRole="button"
              style={[styles.tabBtn, selected && styles.tabBtnActive]}
              onPress={() => setActiveTab(t.key)}
            >
              <Text style={[styles.tabText, selected && styles.tabTextActive]}>{t.label}</Text>
            </Pressable>
          )
        })}
      </View>

      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={colors.primary} size="large" />
          <Text style={styles.muted}>Đang tải...</Text>
        </View>
      ) : null}

      {!loading && activeTab === 'dashboard' && stats ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Thống kê hệ thống</Text>
          {Object.entries(stats).map(([k, v]) => (
            <View key={k} style={styles.statRow}>
              <Text style={styles.muted}>{k}</Text>
              <Text style={styles.bold}>{String(v ?? 0)}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {!loading && activeTab === 'kyc' ? (
        kycList.length === 0 ? (
          <Text style={styles.muted}>Không có hồ sơ KYC nào.</Text>
        ) : (
          kycList.map((item) => (
            <View key={item.userId} style={styles.card}>
              <Text style={styles.bold}>{item.fullName || item.email || item.userId}</Text>
              <Text style={styles.muted}>Trạng thái: {item.status} {item.tier ? `(Tier ${item.tier})` : ''}</Text>
              {item.status === 'PENDING' ? (
                <View style={styles.actionRow}>
                  <Button label="Duyệt" disabled={busyId === item.userId} onPress={() => void handleReviewKyc(item.userId, 'APPROVED')} />
                  <Button label="Từ chối" variant="secondary" disabled={busyId === item.userId} onPress={() => void handleReviewKyc(item.userId, 'REJECTED')} />
                </View>
              ) : null}
            </View>
          ))
        )
      ) : null}

      {!loading && activeTab === 'merchants' ? (
        merchantList.length === 0 ? (
          <Text style={styles.muted}>Không có Merchant nào.</Text>
        ) : (
          merchantList.map((m) => (
            <View key={m.id} style={styles.card}>
              <Text style={styles.bold}>{m.businessName}</Text>
              <Text style={styles.muted}>Trạng thái: {m.status} {m.businessType ? `• ${m.businessType}` : ''}</Text>
              {m.status === 'PENDING' ? (
                <View style={styles.actionRow}>
                  <Button label="Duyệt" disabled={busyId === m.id} onPress={() => void handleReviewMerchant(m.id, 'APPROVED')} />
                  <Button label="Từ chối" variant="secondary" disabled={busyId === m.id} onPress={() => void handleReviewMerchant(m.id, 'REJECTED')} />
                </View>
              ) : null}
            </View>
          ))
        )
      ) : null}

      {!loading && activeTab === 'topups' ? (
        topupList.length === 0 ? (
          <Text style={styles.muted}>Không có lệnh nạp tiền nào.</Text>
        ) : (
          topupList.map((t) => (
            <View key={t.id} style={styles.card}>
              <Text style={styles.bold}>{Number(t.amount).toLocaleString('vi-VN')} VND</Text>
              <Text style={styles.muted}>Trạng thái: {t.status} {t.method ? `• ${t.method}` : ''}</Text>
              {t.status === 'PENDING' ? (
                <View style={styles.actionRow}>
                  <Button label="Duyệt" disabled={busyId === t.id} onPress={() => void handleTopupAction(t.id, 'approve')} />
                  <Button label="Từ chối" variant="secondary" disabled={busyId === t.id} onPress={() => void handleTopupAction(t.id, 'reject')} />
                </View>
              ) : null}
            </View>
          ))
        )
      ) : null}

      <Button label="Làm mới" variant="secondary" onPress={() => void load()} />
    </Screen>
  )
}

const styles = StyleSheet.create({
  tabRow: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  tabBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tabBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tabText: { ...typography.caption, color: colors.text, fontWeight: '600' },
  tabTextActive: { color: '#FFFFFF' },
  centered: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  sectionTitle: { ...typography.sectionTitle, color: colors.text },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  actionRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  muted: { ...typography.caption, color: colors.textMuted },
  bold: { fontWeight: '600', color: colors.text },
  error: { ...typography.caption, color: colors.error },
})
