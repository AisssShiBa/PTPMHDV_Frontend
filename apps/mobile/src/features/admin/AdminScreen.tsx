import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { Button } from '../../components/Button'
import { Screen } from '../../components/Screen'
import { ScreenHeader } from '../../components/ScreenHeader'
import { TextField } from '../../components/TextField'
import { colors, radii, spacing, typography } from '../../theme/tokens'
import {
  extractAdminError,
  mobileAdminApi,
  type AdminDashboardStats,
  type AdminKycItem,
  type AdminMerchantItem,
  type AdminReconciliationReport,
  type AdminTopupItem,
  type AdminVoucherItem,
} from './admin.api'

export type AdminView = 'dashboard' | 'kyc' | 'merchants' | 'topups' | 'vouchers' | 'reconciliation'

type Props = {
  view?: AdminView
  hideTabSwitcher?: boolean
  onBack?: () => void
}

const tabs: { key: AdminView; label: string; title: string }[] = [
  { key: 'dashboard', label: 'Tổng quan', title: 'Tổng quan Quản trị' },
  { key: 'kyc', label: 'KYC', title: 'Duyệt hồ sơ KYC' },
  { key: 'merchants', label: 'Merchant', title: 'Duyệt Merchant' },
  { key: 'topups', label: 'Nạp tiền', title: 'Duyệt Nạp tiền' },
  { key: 'vouchers', label: 'Voucher', title: 'Quản lý Voucher' },
  { key: 'reconciliation', label: 'Đối soát', title: 'Đối soát Sổ cái' },
]

const statusFilters = [
  { key: '', label: 'Tất cả' },
  { key: 'PENDING', label: 'Chờ duyệt' },
  { key: 'APPROVED', label: 'Đã duyệt' },
  { key: 'REJECTED', label: 'Từ chối' },
]

const ACTION_LABELS: Record<string, string> = {
  APPROVE_KYC: 'Duyệt hồ sơ KYC',
  REJECT_KYC: 'Từ chối hồ sơ KYC',
  UPDATE_KYC_TIER: 'Đổi cấp KYC',
  VIEW_KYC_DOCUMENTS: 'Xem ảnh CCCD',
  APPROVE_MERCHANT: 'Duyệt Merchant',
  REJECT_MERCHANT: 'Từ chối Merchant',
  RUN_RECONCILIATION: 'Chạy đối soát',
  ADJUST_ANOMALY: 'Điều chỉnh anomaly',
}

export function AdminScreen({ view = 'dashboard', hideTabSwitcher = false, onBack }: Props) {
  const [activeTab, setActiveTab] = useState<AdminView>(view)
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [stats, setStats] = useState<AdminDashboardStats | null>(null)
  const [kycList, setKycList] = useState<AdminKycItem[]>([])
  const [merchantList, setMerchantList] = useState<AdminMerchantItem[]>([])
  const [topupList, setTopupList] = useState<AdminTopupItem[]>([])
  const [voucherList, setVoucherList] = useState<AdminVoucherItem[]>([])
  const [reportList, setReportList] = useState<AdminReconciliationReport[]>([])
  const [showCreateVoucher, setShowCreateVoucher] = useState(false)
  const [vCode, setVCode] = useState('')
  const [vTitle, setVTitle] = useState('')
  const [vDiscountType, setVDiscountType] = useState<'FIXED' | 'PERCENT'>('FIXED')
  const [vDiscountValue, setVDiscountValue] = useState('10000')
  const [vQuota, setVQuota] = useState('50')

  useEffect(() => {
    void Promise.resolve().then(() => setActiveTab(view))
  }, [view])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const statusParam = statusFilter || undefined
      if (activeTab === 'dashboard') {
        setStats(await mobileAdminApi.getDashboardStats())
      } else if (activeTab === 'kyc') {
        const res =
          statusFilter === 'TIER2_PENDING'
            ? await mobileAdminApi.getKycList(undefined, 'PENDING')
            : await mobileAdminApi.getKycList(statusParam)
        setKycList(res.items)
      } else if (activeTab === 'merchants') {
        const res = await mobileAdminApi.getMerchantList(statusParam)
        setMerchantList(res.items)
      } else if (activeTab === 'topups') {
        setTopupList(await mobileAdminApi.getTopups(statusParam))
      } else if (activeTab === 'vouchers') {
        setVoucherList(await mobileAdminApi.getVouchers(statusParam))
      } else if (activeTab === 'reconciliation') {
        setReportList(await mobileAdminApi.getReconciliationReports())
      }
    } catch (e) {
      setError(extractAdminError(e, 'Không thể tải dữ liệu Admin'))
    } finally {
      setLoading(false)
    }
  }, [activeTab, statusFilter])

  useEffect(() => {
    void Promise.resolve().then(() => load())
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
      setError(extractAdminError(e, 'Thao tác KYC thất bại'))
    } finally {
      setBusyId(null)
    }
  }

  const handleChangeKycTier = async (userId: string, nextTier: 1 | 2) => {
    setBusyId(userId)
    setError(null)
    try {
      await mobileAdminApi.changeKycTier(
        userId,
        nextTier,
        nextTier === 2 ? 'Nâng cấp lên KYC Tier 2 bởi Admin' : 'Hạ về KYC Tier 1 bởi Admin',
      )
      await load()
    } catch (e) {
      setError(extractAdminError(e, 'Đổi cấp KYC thất bại'))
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
      setError(extractAdminError(e, 'Thao tác Merchant thất bại'))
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
      setError(extractAdminError(e, 'Thao tác Topup thất bại'))
    } finally {
      setBusyId(null)
    }
  }

  const handleToggleVoucherStatus = async (voucher: AdminVoucherItem) => {
    const nextStatus = voucher.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE'
    setBusyId(voucher.id)
    setError(null)
    try {
      await mobileAdminApi.updateVoucherStatus(voucher.id, nextStatus)
      await load()
    } catch (e) {
      setError(extractAdminError(e, 'Cập nhật trạng thái voucher thất bại'))
    } finally {
      setBusyId(null)
    }
  }

  const handleCreateVoucher = async () => {
    const code = vCode.trim().toUpperCase()
    const title = vTitle.trim()
    const totalQuota = Number(vQuota)
    if (!code || !title || !vDiscountValue.trim() || !Number.isInteger(totalQuota) || totalQuota <= 0) {
      setError('Vui lòng nhập đầy đủ mã, tiêu đề, giá trị giảm và số lượng hợp lệ.')
      return
    }
    setBusyId('create-voucher')
    setError(null)
    try {
      const now = new Date()
      const endAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
      await mobileAdminApi.createVoucher({
        code,
        title,
        discountType: vDiscountType,
        discountValue: vDiscountValue.trim(),
        minOrderAmount: '0',
        totalQuota,
        perUserLimit: 1,
        startAt: now.toISOString(),
        endAt: endAt.toISOString(),
      })
      setVCode('')
      setVTitle('')
      setShowCreateVoucher(false)
      await load()
    } catch (e) {
      setError(extractAdminError(e, 'Tạo voucher thất bại'))
    } finally {
      setBusyId(null)
    }
  }

  const handleRunReconciliation = async (mode: 'quick' | 'full') => {
    setBusyId(`reconcile-${mode}`)
    setError(null)
    try {
      await mobileAdminApi.runReconciliation(mode)
      await load()
    } catch (e) {
      setError(extractAdminError(e, 'Chạy đối soát thất bại'))
    } finally {
      setBusyId(null)
    }
  }

  const headerTitle = tabs.find((t) => t.key === activeTab)?.title ?? 'Quản trị Admin'

  return (
    <Screen header={<ScreenHeader title={headerTitle} onBack={onBack} badge={false} />}>
      {!hideTabSwitcher ? (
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
      ) : null}

      {activeTab !== 'dashboard' && activeTab !== 'reconciliation' ? (
        <View style={styles.tabRow}>
          {(activeTab === 'vouchers'
            ? [
                { key: '', label: 'Tất cả' },
                { key: 'ACTIVE', label: 'Đang bật' },
                { key: 'PAUSED', label: 'Tạm dừng' },
              ]
            : activeTab === 'kyc'
              ? [
                  { key: '', label: 'Tất cả' },
                  { key: 'PENDING', label: 'Chờ duyệt' },
                  { key: 'TIER2_PENDING', label: 'Chờ Cấp 2' },
                  { key: 'APPROVED', label: 'Đã duyệt' },
                  { key: 'REJECTED', label: 'Từ chối' },
                ]
              : statusFilters
          ).map((f) => {
            const selected = statusFilter === f.key
            return (
              <Pressable
                key={f.key || 'ALL'}
                accessibilityRole="button"
                style={[styles.tabBtn, selected && styles.tabBtnActive]}
                onPress={() => setStatusFilter(f.key)}
              >
                <Text style={[styles.tabText, selected && styles.tabTextActive]}>{f.label}</Text>
              </Pressable>
            )
          })}
        </View>
      ) : null}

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
        <>
          <View style={styles.kpiGrid}>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Tổng người dùng</Text>
              <Text style={styles.kpiValue}>{stats.users?.total ?? 0}</Text>
              <Text style={styles.muted}>
                {stats.users?.kycBreakdown?.approved ?? 0} đã xác thực
              </Text>
            </View>

            <View style={[styles.kpiCard, styles.kpiCardWarn]}>
              <Text style={styles.kpiLabelWarn}>KYC chờ duyệt</Text>
              <Text style={styles.kpiValueWarn}>{stats.users?.kycBreakdown?.pending ?? 0}</Text>
              <Text style={styles.muted}>hồ sơ đang chờ</Text>
            </View>

            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Merchant chờ duyệt</Text>
              <Text style={styles.kpiValue}>{stats.merchants?.statusBreakdown?.pending ?? 0}</Text>
              <Text style={styles.muted}>Tổng {stats.merchants?.total ?? 0} đối tác</Text>
            </View>

            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Thao tác hôm nay</Text>
              <Text style={styles.kpiValue}>{stats.audits?.todayActionsCount ?? 0}</Text>
              <Text style={styles.muted}>Tổng {stats.audits?.totalLogs ?? 0} nhật ký</Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Phân bổ hồ sơ KYC</Text>
            <View style={styles.statRow}>
              <Text style={styles.muted}>Chưa nộp</Text>
              <Text style={styles.bold}>{stats.users?.kycBreakdown?.none ?? 0}</Text>
            </View>
            <View style={styles.statRow}>
              <Text style={styles.muted}>Chờ duyệt</Text>
              <Text style={styles.bold}>{stats.users?.kycBreakdown?.pending ?? 0}</Text>
            </View>
            <View style={styles.statRow}>
              <Text style={styles.muted}>Đã duyệt</Text>
              <Text style={styles.bold}>{stats.users?.kycBreakdown?.approved ?? 0}</Text>
            </View>
            <View style={[styles.statRow, styles.statRowLast]}>
              <Text style={styles.muted}>Từ chối</Text>
              <Text style={styles.bold}>{stats.users?.kycBreakdown?.rejected ?? 0}</Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Trạng thái Merchant</Text>
            <View style={styles.statRow}>
              <Text style={styles.muted}>Chờ duyệt</Text>
              <Text style={styles.bold}>{stats.merchants?.statusBreakdown?.pending ?? 0}</Text>
            </View>
            <View style={styles.statRow}>
              <Text style={styles.muted}>Đã duyệt</Text>
              <Text style={styles.bold}>{stats.merchants?.statusBreakdown?.approved ?? 0}</Text>
            </View>
            <View style={[styles.statRow, styles.statRowLast]}>
              <Text style={styles.muted}>Từ chối</Text>
              <Text style={styles.bold}>{stats.merchants?.statusBreakdown?.rejected ?? 0}</Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Nhật ký thao tác gần đây</Text>
            {!stats.audits?.recentActivities?.length ? (
              <Text style={styles.muted}>Chưa có thao tác nào được ghi nhận.</Text>
            ) : (
              stats.audits.recentActivities.slice(0, 6).map((act, idx) => (
                <View key={act.id || `act-${idx}`} style={styles.statRow}>
                  <View style={{ flex: 1, paddingRight: spacing.sm }}>
                    <Text style={styles.bold}>{ACTION_LABELS[act.action] ?? act.action}</Text>
                    {act.detail ? <Text style={styles.muted}>{act.detail}</Text> : null}
                  </View>
                  <Text style={styles.muted}>
                    {act.createdAt ? new Date(act.createdAt).toLocaleDateString('vi-VN') : ''}
                  </Text>
                </View>
              ))
            )}
          </View>
        </>
      ) : null}

      {!loading && activeTab === 'kyc' ? (
        kycList.length === 0 ? (
          <Text style={styles.muted}>Không có hồ sơ KYC nào.</Text>
        ) : (
          kycList.map((item, idx) => {
            const targetId = item.authUserId ?? item.userId ?? ''
            const itemStatus = item.kycStatus ?? item.status ?? 'NONE'
            const itemTier = item.kycTier ?? item.tier
            return (
              <View key={targetId || `kyc-${idx}`} style={styles.card}>
                <Text style={styles.bold}>{item.fullName || item.email || targetId}</Text>
                <Text style={styles.muted}>
                  Trạng thái: {itemStatus} {itemTier ? `(Tier ${itemTier})` : ''}
                </Text>
                {item.tier2RequestStatus === 'PENDING' && itemTier === 1 ? (
                  <Text style={styles.bold}>
                    Đang yêu cầu lên Cấp 2{item.tier2RequestReason ? ` • ${item.tier2RequestReason}` : ''}
                  </Text>
                ) : null}
                {itemStatus === 'PENDING' && targetId ? (
                  <View style={styles.actionRow}>
                    <Button label="Duyệt" disabled={busyId === targetId} onPress={() => void handleReviewKyc(targetId, 'APPROVED')} />
                    <Button label="Từ chối" variant="secondary" disabled={busyId === targetId} onPress={() => void handleReviewKyc(targetId, 'REJECTED')} />
                  </View>
                ) : null}
                {itemStatus === 'APPROVED' && targetId ? (
                  <View style={styles.actionRow}>
                    {itemTier === 2 ? (
                      <Button label="Hạ về Tier 1" variant="secondary" disabled={busyId === targetId} onPress={() => void handleChangeKycTier(targetId, 1)} />
                    ) : (
                      <Button label="Nâng lên Tier 2" disabled={busyId === targetId} onPress={() => void handleChangeKycTier(targetId, 2)} />
                    )}
                  </View>
                ) : null}
              </View>
            )
          })
        )
      ) : null}

      {!loading && activeTab === 'merchants' ? (
        merchantList.length === 0 ? (
          <Text style={styles.muted}>Không có Merchant nào.</Text>
        ) : (
          merchantList.map((m, idx) => (
            <View key={m.id || `merchant-${idx}`} style={styles.card}>
              <Text style={styles.bold}>{m.businessName}</Text>
              <Text style={styles.muted}>
                Trạng thái: {m.status} {m.taxId ? `• MST: ${m.taxId}` : ''}
              </Text>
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
          topupList.map((t, idx) => (
            <View key={t.id || `topup-${idx}`} style={styles.card}>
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

      {!loading && activeTab === 'vouchers' ? (
        <>
          <Button
            label={showCreateVoucher ? 'Đóng form tạo voucher' : 'Tạo voucher mới'}
            variant={showCreateVoucher ? 'secondary' : 'primary'}
            onPress={() => setShowCreateVoucher((prev) => !prev)}
          />
          {showCreateVoucher ? (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Tạo voucher mới</Text>
              <TextField
                label="Mã voucher *"
                autoCapitalize="characters"
                placeholder="VD: SALE20K"
                value={vCode}
                onChangeText={setVCode}
              />
              <TextField
                label="Tiêu đề *"
                placeholder="VD: Giảm 20.000đ đơn từ 0đ"
                value={vTitle}
                onChangeText={setVTitle}
              />
              <View style={styles.tabRow}>
                {(['FIXED', 'PERCENT'] as const).map((dt) => {
                  const selected = vDiscountType === dt
                  return (
                    <Pressable
                      key={dt}
                      accessibilityRole="button"
                      style={[styles.tabBtn, selected && styles.tabBtnActive]}
                      onPress={() => setVDiscountType(dt)}
                    >
                      <Text style={[styles.tabText, selected && styles.tabTextActive]}>
                        {dt === 'FIXED' ? 'Giảm cố định (VND)' : 'Giảm theo %'}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
              <TextField
                label={vDiscountType === 'FIXED' ? 'Số tiền giảm (VND) *' : 'Phần trăm giảm (%) *'}
                keyboardType="numeric"
                value={vDiscountValue}
                onChangeText={setVDiscountValue}
              />
              <TextField
                label="Tổng lượt phát hành *"
                keyboardType="numeric"
                value={vQuota}
                onChangeText={setVQuota}
              />
              <Button
                label="Lưu voucher"
                loading={busyId === 'create-voucher'}
                loadingLabel="Đang tạo..."
                onPress={() => void handleCreateVoucher()}
              />
            </View>
          ) : null}

          {voucherList.length === 0 ? (
            <Text style={styles.muted}>Chưa có voucher nào.</Text>
          ) : (
            voucherList.map((v) => (
              <View key={v.id} style={styles.card}>
                <View style={styles.statRow}>
                  <Text style={styles.bold}>{v.code}</Text>
                  <Text style={styles.muted}>{v.status}</Text>
                </View>
                <Text style={styles.bold}>{v.title}</Text>
                <Text style={styles.muted}>
                  Giảm: {v.discountType === 'PERCENT' ? `${v.discountValue}%` : `${Number(v.discountValue).toLocaleString('vi-VN')}đ`} • Đã dùng: {v.usedCount}/{v.totalQuota}
                </Text>
                <View style={styles.actionRow}>
                  <Button
                    label={v.status === 'ACTIVE' ? 'Tạm dừng' : 'Kích hoạt'}
                    variant="secondary"
                    disabled={busyId === v.id}
                    onPress={() => void handleToggleVoucherStatus(v)}
                  />
                </View>
              </View>
            ))
          )}
        </>
      ) : null}

      {!loading && activeTab === 'reconciliation' ? (
        <>
          <View style={styles.actionRow}>
            <Button
              label="Đối soát nhanh"
              loading={busyId === 'reconcile-quick'}
              disabled={busyId !== null}
              onPress={() => void handleRunReconciliation('quick')}
            />
            <Button
              label="Đối soát toàn bộ"
              variant="secondary"
              loading={busyId === 'reconcile-full'}
              disabled={busyId !== null}
              onPress={() => void handleRunReconciliation('full')}
            />
          </View>
          {reportList.length === 0 ? (
            <Text style={styles.muted}>Chưa có báo cáo đối soát nào.</Text>
          ) : (
            reportList.map((rep) => (
              <View key={rep.id} style={styles.card}>
                <View style={styles.statRow}>
                  <Text style={styles.bold}>Báo cáo #{rep.id}</Text>
                  <Text style={styles.muted}>{rep.status}</Text>
                </View>
                <Text style={styles.muted}>
                  Chế độ: {rep.mode ?? 'quick'} • Ví kiểm tra: {rep.totalWallets ?? 0} • Bất thường: {rep.anomalyCount ?? 0}
                </Text>
                <Text style={styles.muted}>
                  {rep.createdAt ? new Date(rep.createdAt).toLocaleString('vi-VN') : ''}
                </Text>
              </View>
            ))
          )}
        </>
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
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  kpiCard: {
    width: '48%',
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 2,
  },
  kpiCardWarn: {
    backgroundColor: colors.warningBackground,
    borderColor: '#FDE68A',
  },
  kpiLabel: { ...typography.caption, color: colors.textMuted, fontWeight: '600' },
  kpiLabelWarn: { ...typography.caption, color: colors.warning, fontWeight: '700' },
  kpiValue: { fontSize: 24, fontWeight: '700', color: colors.text },
  kpiValueWarn: { fontSize: 24, fontWeight: '700', color: colors.warning },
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
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  statRowLast: {
    borderBottomWidth: 0,
  },
  actionRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  muted: { ...typography.caption, color: colors.textMuted },
  bold: { fontWeight: '600', color: colors.text },
  error: { ...typography.caption, color: colors.error },
})
