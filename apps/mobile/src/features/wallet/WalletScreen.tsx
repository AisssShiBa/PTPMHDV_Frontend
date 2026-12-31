import { useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  ChevronRight,
  Eye,
  EyeOff,
  HandCoins,
  Lock,
  Plus,
  QrCode,
  ReceiptText,
  Send,
  ShieldAlert,
  Smartphone,
  Ticket,
  Train,
} from 'lucide-react-native'
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import type { FeatureScaffoldModel, ScaffoldNavigation } from '../../lib/featureScaffold'
import { Screen } from '../../components/Screen'
import { Button } from '../../components/Button'
import { PreviewInspector } from '../../components/PreviewInspector'
import { MyQrModal } from '../qr/MyQrModal'
import { colors, radii, spacing, typography } from '../../theme/tokens'
import { formatVnd } from '../../lib/money'
import { useWalletPreview, type WalletPreviewModel, type WalletPreviewOptions } from './useWalletPreview'
import { WalletHistory } from './WalletHistory'
import { WalletTransactionDetail } from './WalletTransactionDetail'
import type { WalletView } from './types'

type Props = {
  view: WalletView
  recordId?: string
  dataSource?: WalletPreviewOptions
  accountName?: string
  accountPhone?: string
  onScan?: () => void
  onHistory?: () => void
  onBill?: () => void
  onTravel?: () => void
  onVoucher?: () => void
  onNotifications?: () => void
} & ScaffoldNavigation

export function WalletScreen({ view, recordId, dataSource = { mode: 'preview' }, ...navigation }: Props) {
  const model = useWalletPreview(view, recordId, dataSource)
  const [inspect, setInspect] = useState(false)
  const isPreview = model.source !== 'api'

  if (view === 'overview') {
    return <WalletOverview model={model} dataSource={dataSource} {...navigation} />
  }

  return (
    <View style={{ flex: 1 }}>
      {view === 'history' ? (
        <WalletHistory
          {...model.history}
          onItemPress={navigation.onItemPress}
          onBack={navigation.onBack}
          onInspect={isPreview ? () => setInspect(true) : undefined}
        />
      ) : (
        <WalletTransactionDetail
          {...model.detail}
          onBack={navigation.onBack}
          onInspect={isPreview ? () => setInspect(true) : undefined}
          backLabel={navigation.backLabel ?? 'Quay lại Lịch sử giao dịch'}
        />
      )}
      {isPreview ? (
        <PreviewInspector
          visible={inspect}
          onClose={() => setInspect(false)}
          model={model as unknown as FeatureScaffoldModel}
        />
      ) : null}
    </View>
  )
}

function WalletOverview({
  model,
  dataSource,
  accountName,
  accountPhone,
  actions,
  onScan,
  onHistory,
  onBill,
  onTravel,
  onVoucher,
  onItemPress,
  onNotifications,
}: { model: WalletPreviewModel } & Omit<Props, 'view'>) {
  const history = useWalletPreview('history', undefined, dataSource)
  const [inspect, setInspect] = useState(false)
  const [myQrOpen, setMyQrOpen] = useState(false)
  const action = (label: string) => actions?.find((item) => item.label === label)?.onPress
  const isPreview = model.source !== 'api'
  const name = isPreview ? undefined : accountName?.trim()

  const handleOverviewRefresh = async () => {
    await Promise.allSettled([
      Promise.resolve(model.onRefresh?.()),
      Promise.resolve(history.history.onRefresh?.()),
    ])
  }

  return (
    <Screen
      scrollable={false}
      padded={false}
      avoidKeyboard={false}
      testID="wallet-overview"
      header={
        <View style={s.header}>
          <View style={s.avatar}>
            <Text style={s.avatarText}>{name ? name.charAt(0).toLocaleUpperCase('vi-VN') : model.ui.initial}</Text>
          </View>
          <View style={s.grow}>
            <View style={s.line}>
              <Text accessibilityRole="header" numberOfLines={1} style={s.greeting}>
                {name ? `Xin chào, ${name}` : model.ui.greeting}
              </Text>
              {isPreview ? (
                <Pressable onLongPress={() => setInspect(true)} accessibilityLabel="Bản mô phỏng">
                  <Text style={s.badge}>Mô phỏng</Text>
                </Pressable>
              ) : null}
            </View>
            <Text style={s.muted}>{model.ui.subtitle}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Thông báo"
            disabled={!onNotifications}
            onPress={onNotifications}
            style={s.bell}
          >
            <Bell size={20} color={colors.text} strokeWidth={1.8} />
            <View style={s.dot} />
          </Pressable>
        </View>
      }
    >
      {isPreview ? (
        <PreviewInspector
          visible={inspect}
          onClose={() => setInspect(false)}
          model={model as unknown as FeatureScaffoldModel}
          actions={[
            { label: 'Lịch sử: có dữ liệu', onPress: () => history.setStatus('success') },
            { label: 'Lịch sử: đang tải', onPress: () => history.setStatus('loading') },
            { label: 'Lịch sử: lỗi', onPress: () => history.setStatus('error') },
            { label: 'Lịch sử: rỗng', onPress: () => history.setStatus('empty') },
          ]}
        />
      ) : null}

      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={Boolean(model.refreshing || history.refreshing)}
            onRefresh={() => {
              void handleOverviewRefresh()
            }}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      >
        <BalanceCard model={model} accountPhone={accountPhone} onOpenMyQr={() => setMyQrOpen(true)} />
        <LimitsCard model={model} />

        <View style={s.shortcuts}>
          <Shortcut label="Quét QR" icon={QrCode} onPress={onScan} />
          <Shortcut label="QR của tôi" icon={QrCode} onPress={() => setMyQrOpen(true)} />
          <Shortcut label="Chuyển" icon={Send} onPress={action('Chuyển tiền')} />
          <Shortcut label="Nạp tiền" icon={Plus} onPress={action('Nạp tiền')} />
          <Shortcut label="Rút" icon={HandCoins} onPress={action('Rút tiền')} />
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Tiện ích</Text>
          <Text style={s.muted}>Dịch vụ giả lập</Text>
        </View>
        <View style={s.utilities}>
          <Utility
            label="Nạp điện thoại"
            caption="Viettel, Vina, Mobi"
            icon={Smartphone}
            onPress={action('Tiện ích')}
          />
          <Utility
            label="Thanh toán hóa đơn"
            caption="Điện, nước, internet"
            icon={ReceiptText}
            onPress={onBill}
          />
        </View>
        <View style={s.utilities}>
          <Utility
            label="Đặt vé tàu, xe, phim"
            caption="Xe buýt, tàu hỏa, rạp phim"
            icon={Train}
            onPress={onTravel}
          />
          <Utility
            label="Kho Voucher"
            caption="Lưu & áp mã giảm giá"
            icon={Ticket}
            onPress={onVoucher}
          />
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Giao dịch gần đây</Text>
          <Pressable accessibilityRole="button" onPress={onHistory} style={s.viewAll}>
            <Text style={s.link}>Xem tất cả</Text>
            <ChevronRight size={16} color={colors.primary} />
          </Pressable>
        </View>
        <RecentTransactions model={history} onItemPress={onItemPress} />

        <Text style={s.footer}>FinVault · Đồ án mô phỏng ví điện tử, không phải dịch vụ tài chính thật.</Text>
      </ScrollView>
      <MyQrModal
        visible={myQrOpen}
        onClose={() => setMyQrOpen(false)}
        fullName={name}
        recipient={accountPhone}
      />
    </Screen>
  )
}

function BalanceCard({
  model,
  accountPhone,
  onOpenMyQr,
}: {
  model: WalletPreviewModel
  accountPhone?: string
  onOpenMyQr?: () => void
}) {
  const [hidden, setHidden] = useState(false)
  const [available, held, kyc] = model.page.rows ?? []
  const isLocked = model.wallet?.status === 'LOCKED'

  if (model.status === 'loading') {
    return (
      <View style={s.loading}>
        <ActivityIndicator color={colors.primary} />
        <Text style={s.muted}>Đang tải số dư ví...</Text>
      </View>
    )
  }

  if (model.status === 'error') {
    return (
      <View style={s.loading}>
        <ShieldAlert size={28} color={colors.error} />
        <Text style={s.sectionTitle}>Không thể tải thông tin ví</Text>
        <Text style={s.muted}>{model.errorMessage || 'Lỗi kết nối máy chủ. Vui lòng thử lại.'}</Text>
        <Button label="Thử lại" onPress={() => model.onRefresh?.()} />
      </View>
    )
  }

  if (model.status === 'empty' || !available) {
    return (
      <View style={s.loading}>
        <Text style={s.sectionTitle}>Chưa có dữ liệu số dư</Text>
        <Text style={s.muted}>Tài khoản chưa có ví hoạt động. Vui lòng làm mới hoặc liên hệ hỗ trợ.</Text>
        <Button label="Làm mới" onPress={() => model.onRefresh?.()} />
      </View>
    )
  }

  return (
    <View style={s.balance}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox="0 0 400 200" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="walletGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0" stopColor={colors.primary} />
              <Stop offset="1" stopColor={colors.accent} />
            </LinearGradient>
          </Defs>
          <Rect width={400} height={200} fill="url(#walletGradient)" />
          <Circle cx={380} cy={190} r={70} fill={colors.surface} opacity={0.05} />
          <Circle cx={320} cy={0} r={50} fill={colors.surface} opacity={0.05} />
        </Svg>
      </View>

      <View style={s.balanceRow}>
        <View style={[s.line, s.balanceLabel]}>
          <Text style={[s.white, s.balanceLabel]}>{available.label}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Hiện số dư' : 'Ẩn số dư'}
            onPress={() => setHidden((value) => !value)}
            style={s.eye}
          >
            {hidden ? (
              <EyeOff size={16} color={colors.primaryForeground} />
            ) : (
              <Eye size={16} color={colors.primaryForeground} />
            )}
          </Pressable>
        </View>
        {isLocked ? (
          <View style={s.lockedBadge}>
            <Lock size={12} color={colors.error} />
            <Text style={s.lockedText}>Ví bị khóa</Text>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mở mã QR của tôi"
            onPress={onOpenMyQr}
          >
            <Text style={s.study}>{accountPhone?.trim() ? `STK: ${accountPhone.trim()}` : 'Ví chính'}</Text>
          </Pressable>
        )}
      </View>

      <Text style={s.balanceAmount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55}>
        {hidden ? '•••••• ₫' : available.value}
      </Text>

      <View style={s.balanceBottom}>
        <View style={s.balanceRow}>
          <Text style={[s.white, s.balanceLabel]}>
            {held?.label}: <Text style={s.boldWhite}>{hidden ? '•••••• ₫' : held?.value}</Text>
          </Text>
          <Text style={s.kyc}>✓ {kyc?.value}</Text>
        </View>
        <Text style={s.balanceNote}>Khoản chờ đối soát, không trừ lần nữa khỏi số dư khả dụng.</Text>
      </View>
    </View>
  )
}

function LimitsCard({ model }: { model: WalletPreviewModel }) {
  if (model.status !== 'success') return null

  const limits = model.limits

  return (
    <View style={s.limitsCard}>
      <Text style={s.limitsTitle}>Hạn mức giao dịch</Text>
      {limits?.dailyLimit ? (
        <View style={s.limitsBody}>
          <View style={s.limitRow}>
            <Text style={s.limitLabel}>Hạn mức ngày:</Text>
            <Text style={s.limitValue}>
              {formatVnd(limits.dailyUsed ?? '0')} / {formatVnd(limits.dailyLimit)}
            </Text>
          </View>
          {limits.dailyRemaining ? (
            <View style={s.limitRow}>
              <Text style={s.limitSubLabel}>Còn lại trong ngày:</Text>
              <Text style={s.limitRemaining}>{formatVnd(limits.dailyRemaining)}</Text>
            </View>
          ) : null}
          {limits.monthlyLimit ? (
            <View style={[s.limitRow, { marginTop: 4 }]}>
              <Text style={s.limitLabel}>Hạn mức tháng:</Text>
              <Text style={s.limitValue}>
                {formatVnd(limits.monthlyUsed ?? '0')} / {formatVnd(limits.monthlyLimit)}
              </Text>
            </View>
          ) : null}
        </View>
      ) : (
        <Text style={s.muted}>Chưa cấu hình hạn mức giao dịch cho tài khoản này.</Text>
      )}
    </View>
  )
}

function Shortcut({
  label,
  icon: Icon,
  onPress,
}: {
  label: string
  icon: typeof QrCode
  onPress?: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={!onPress}
      onPress={onPress}
      style={s.shortcut}
    >
      <View style={s.shortcutCircle}>
        <Icon size={24} color={colors.primary} strokeWidth={1.7} />
      </View>
      <Text style={s.shortcutLabel}>{label}</Text>
    </Pressable>
  )
}

function Utility({
  label,
  caption,
  icon: Icon,
  onPress,
}: {
  label: string
  caption: string
  icon: typeof QrCode
  onPress?: () => void
}) {
  return (
    <Pressable accessibilityRole="button" disabled={!onPress} onPress={onPress} style={s.utility}>
      <View style={s.section}>
        <View style={s.utilityIcon}>
          <Icon size={21} color={colors.primary} strokeWidth={1.7} />
        </View>
        <Text style={s.badge}>Mô phỏng</Text>
      </View>
      <Text style={s.utilityTitle}>{label}</Text>
      <Text style={s.muted}>{caption}</Text>
    </Pressable>
  )
}

function RecentTransactions({
  model,
  onItemPress,
}: {
  model: WalletPreviewModel
  onItemPress?: (id: string) => void
}) {
  const { status, groups, errorMessage, onRefresh } = model.history
  if (status === 'loading') return <ActivityIndicator color={colors.primary} />
  if (status === 'error') {
    return (
      <View style={s.loading}>
        <Text style={s.sectionTitle}>Không thể tải lịch sử giao dịch</Text>
        {errorMessage ? <Text style={s.muted}>{errorMessage}</Text> : null}
        <Button label="Thử lại" onPress={() => (onRefresh ?? model.onRefresh)?.()} />
      </View>
    )
  }
  const items = groups.flatMap((group) => group.items).slice(0, 4)
  if (!items.length) {
    return (
      <View style={s.loading}>
        <Text style={s.sectionTitle}>Chưa có giao dịch nào</Text>
      </View>
    )
  }
  return (
    <View style={s.transactions}>
      {items.map((item) => (
        <Pressable
          key={item.id}
          accessibilityRole="button"
          disabled={!onItemPress}
          onPress={() => onItemPress?.(item.id)}
          style={s.transaction}
        >
          <View style={[s.transactionIcon, item.flow === 'in' && s.incomingBackground]}>
            {item.flow === 'in' ? (
              <ArrowDownLeft size={22} color={colors.incoming} />
            ) : (
              <ArrowUpRight size={22} color={colors.outgoing} />
            )}
          </View>
          <View style={s.grow}>
            <Text style={s.transactionTitle}>{item.title}</Text>
            <Text numberOfLines={1} style={s.muted}>
              {item.note ? `${item.detail} · ${item.note}` : item.detail}
            </Text>
          </View>
          <View style={s.end}>
            <Text style={[s.transactionAmount, item.flow === 'in' && s.incoming]}>
              {item.amountLabel}
            </Text>
            <Text style={s.posted}>{item.statusLabel}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  )
}

const s = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { ...typography.sectionTitle, color: colors.primary },
  grow: { flex: 1, minWidth: 0, gap: 3 },
  greeting: { ...typography.sectionTitle, fontSize: 17, color: colors.text, flexShrink: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  badge: {
    ...typography.caption,
    fontSize: 10,
    lineHeight: 14,
    color: colors.warning,
    backgroundColor: colors.warningBackground,
    borderRadius: 20,
    paddingHorizontal: 7,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  lockedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.errorBackground,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  lockedText: { ...typography.caption, fontSize: 10, color: colors.error, fontFamily: 'BeVietnamPro-SemiBold' },
  muted: { ...typography.caption, color: colors.textMuted },
  bell: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dot: {
    position: 'absolute',
    right: 12,
    top: 10,
    width: 7,
    height: 7,
    backgroundColor: colors.error,
    borderRadius: 4,
  },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 32, gap: 16 },
  balance: {
    backgroundColor: colors.primary,
    borderRadius: radii.card,
    padding: 16,
    minHeight: 176,
    overflow: 'hidden',
    gap: 3,
  },
  balanceRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  balanceLabel: { flexShrink: 1 },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  white: { ...typography.caption, color: colors.primaryForeground },
  boldWhite: { fontFamily: 'BeVietnamPro-SemiBold' },
  eye: { minHeight: 32, minWidth: 32, justifyContent: 'center', alignItems: 'center' },
  study: {
    ...typography.caption,
    fontSize: 10,
    color: colors.primaryForeground,
    borderWidth: 1,
    borderColor: colors.primaryForeground,
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  balanceAmount: {
    ...typography.balance,
    fontSize: 34,
    lineHeight: 44,
    color: colors.primaryForeground,
  },
  balanceBottom: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.primaryForeground,
    marginTop: 8,
    paddingTop: 10,
    gap: 5,
  },
  kyc: {
    ...typography.caption,
    color: colors.primaryForeground,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.primaryForeground,
  },
  balanceNote: { ...typography.caption, fontSize: 10, color: colors.primaryForeground },
  limitsCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 8,
  },
  limitsTitle: { ...typography.label, fontFamily: 'BeVietnamPro-SemiBold', color: colors.text, fontSize: 14 },
  limitsBody: { gap: 6 },
  limitRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  limitLabel: { ...typography.caption, color: colors.textMuted },
  limitSubLabel: { ...typography.caption, color: colors.textMuted, fontSize: 11 },
  limitValue: { ...typography.caption, fontFamily: 'BeVietnamPro-SemiBold', color: colors.text },
  limitRemaining: { ...typography.caption, fontFamily: 'BeVietnamPro-SemiBold', color: colors.success },
  shortcuts: { flexDirection: 'row', paddingVertical: 4 },
  shortcut: { flex: 1, alignItems: 'center', gap: 7 },
  shortcutCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutLabel: { ...typography.label, fontSize: 12, color: colors.text },
  sectionTitle: { ...typography.sectionTitle, color: colors.text },
  utilities: { flexDirection: 'row', gap: 12 },
  utility: {
    flex: 1,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.surface,
    gap: 8,
  },
  utilityIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  utilityTitle: { ...typography.label, fontFamily: 'BeVietnamPro-SemiBold', color: colors.text },
  viewAll: { flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 36 },
  link: { ...typography.label, color: colors.primary },
  transactions: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  transaction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    minHeight: 72,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  transactionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  incomingBackground: { backgroundColor: colors.successBackground },
  outgoingBackground: { backgroundColor: colors.errorBackground },
  incoming: { color: colors.incoming },
  transactionTitle: { ...typography.label, color: colors.text, fontFamily: 'BeVietnamPro-SemiBold' },
  end: { alignItems: 'flex-end', gap: 3 },
  transactionAmount: { ...typography.label, color: colors.text, fontVariant: ['tabular-nums'] },
  posted: { ...typography.caption, fontSize: 10, color: colors.success },
  loading: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, gap: 12, minHeight: 140, alignItems: 'center', justifyContent: 'center' },
  footer: { ...typography.caption, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.lg },
})
