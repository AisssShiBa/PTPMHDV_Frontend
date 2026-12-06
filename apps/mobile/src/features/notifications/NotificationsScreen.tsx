import type { ScaffoldNavigation } from '../../lib/featureScaffold'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { ArrowDownLeft, Bell, ShieldCheck, TriangleAlert } from 'lucide-react-native'
import { PreviewCard, PreviewLayout } from '../../components/PreviewLayout'
import { Screen } from '../../components/Screen'
import { ScreenHeader } from '../../components/ScreenHeader'
import { featureStyles as s } from '../../theme/featureStyles'
import { colors, typography } from '../../theme/tokens'
import { useNotificationsPreview } from './useNotificationsPreview'
import { useNotifications } from './useNotifications'
import { formatNotificationRelativeTime, mapNotificationType } from './notification.presentation'
import { useState } from 'react'
import type { NotificationDto } from './notification.schema'
import type { NotificationsView } from './types'

export function NotificationsScreen({ view, ownerId, refreshRevision, onRead, ...navigation }: {
  view: NotificationsView
  ownerId?: string
  refreshRevision?: number
  onRead?: () => void
} & ScaffoldNavigation) {
  const preview = !ownerId
  const previewModel = useNotificationsPreview(view)
  const realModel = useNotifications(ownerId ?? null, refreshRevision)
  const [unreadOnly, setUnreadOnly] = useState(false)
  if (preview) {
    const model = previewModel
  return <PreviewLayout model={model} navigation={navigation} headerRight={<Pressable accessibilityRole="button" accessibilityLabel="Đánh dấu tất cả đã đọc" disabled={model.unreadCount === 0} onPress={model.markAllRead} style={local.readAll}><Text style={local.readAllText}>Đã đọc tất cả</Text></Pressable>}>
    <View style={local.tabs}>{[{ label: 'Tất cả', count: model.totalCount, unread: false }, { label: 'Chưa đọc', count: model.unreadCount, unread: true }].map((tab) => <Pressable key={tab.label} accessibilityRole="button" accessibilityState={{ selected: model.unreadOnly === tab.unread }} onPress={() => model.setUnreadOnly(tab.unread)} style={[local.tab, model.unreadOnly === tab.unread && local.active]}><Text style={model.unreadOnly === tab.unread ? local.activeText : s.muted}>{tab.label} {tab.count}</Text></Pressable>)}</View>
    {model.items.length ? model.items.map((item) => { const Icon = item.type.includes('KYC') ? ShieldCheck : item.type.includes('RELEASED') ? TriangleAlert : ArrowDownLeft; return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${item.message}. ${item.read ? 'Đã đọc' : 'Chưa đọc'}`} onPress={() => model.markRead(item.id)} style={[local.notification, !item.read && local.unread]}><View style={[local.icon, item.type.includes('RELEASED') && local.warning]}><Icon size={19} color={item.type.includes('RELEASED') ? colors.warning : colors.primary} strokeWidth={1.8} /></View><View style={s.grow}><Text style={local.message}>{item.message}</Text><Text style={local.description}>Thông báo tài khoản FinVault · Mô phỏng</Text><Text style={local.date}>{item.dateLabel}</Text></View>{!item.read ? <View style={local.dot} /> : null}</Pressable> }) : <PreviewCard><View style={s.center}><Bell size={36} color={colors.textMuted} /><Text style={s.section}>Bạn chưa có thông báo mới nào</Text><Text style={s.muted}>Các biến động số dư và thông tin tài khoản sẽ xuất hiện tại đây.</Text></View></PreviewCard>}
  </PreviewLayout>
  }

  const page = realModel.page
  const items = page?.notifications ?? []
  const filtered = unreadOnly ? items.filter((item) => !item.read) : items
  const empty = !realModel.loading && !realModel.error && filtered.length === 0
  return <Screen header={<ScreenHeader title="Thông báo" onBack={navigation.onBack} badge={false} right={<Pressable accessibilityRole="button" accessibilityLabel="Đánh dấu tất cả đã đọc" disabled={!page || page.unreadCount === 0} onPress={() => void realModel.markAllRead().then(onRead)} style={local.readAll}><Text style={local.readAllText}>Đã đọc tất cả</Text></Pressable>} />}>
    {realModel.newNotificationToast ? <View style={local.toast}><Text style={local.toastText}>{realModel.newNotificationToast}</Text></View> : null}
    <View style={local.tabs}>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: !unreadOnly }} onPress={() => setUnreadOnly(false)} style={[local.tab, !unreadOnly && local.active]}>
        <Text style={!unreadOnly ? local.activeText : s.muted}>Tất cả {page?.pagination.total ?? 0}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: unreadOnly }} onPress={() => setUnreadOnly(true)} style={[local.tab, unreadOnly && local.active]}>
        <Text style={unreadOnly ? local.activeText : s.muted}>Chưa đọc {page?.unreadCount ?? 0}</Text>
      </Pressable>
    </View>
    {realModel.loading && !page ? <View style={s.center}><ActivityIndicator color={colors.primary} /><Text style={s.muted}>Đang tải thông báo...</Text></View> : null}
    {realModel.error ? <PreviewCard><View style={s.center}><Text style={s.section}>Mất kết nối</Text><Text style={s.muted}>{realModel.error}</Text><Pressable accessibilityRole="button" onPress={realModel.retry} style={local.retry}><Text style={local.retryText}>Thử lại</Text></Pressable></View></PreviewCard> : null}
    {empty ? <PreviewCard><View style={s.center}><Bell size={36} color={colors.textMuted} /><Text style={s.section}>{unreadOnly ? 'Không có thông báo chưa đọc' : 'Bạn chưa có thông báo mới nào'}</Text></View></PreviewCard> : null}
    {filtered.map((item: NotificationDto) => {
      const presentation = mapNotificationType(item.type)
      const Icon = item.type.includes('KYC') ? ShieldCheck : item.type.includes('RELEASED') ? TriangleAlert : presentation.icon === 'wallet' ? ArrowDownLeft : Bell
      return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${item.message}. ${item.read ? 'Đã đọc' : 'Chưa đọc'}`} onPress={() => void realModel.markRead(item.id).then(onRead)} style={[local.notification, !item.read && local.unread]}>
        <View style={[local.icon, { backgroundColor: presentation.background }]}><Icon size={19} color={presentation.color} strokeWidth={1.8} /></View>
        <View style={s.grow}><Text style={local.message}>{item.message}</Text><Text style={local.description}>{presentation.label} · FinVault</Text><Text style={local.date}>{formatNotificationRelativeTime(item.createdAt)}</Text></View>
        {!item.read ? <View style={local.dot} /> : null}
      </Pressable>
    })}
    {realModel.hasMore ? <Pressable accessibilityRole="button" onPress={realModel.loadMore} style={local.retry}><Text style={local.retryText}>Tải thêm</Text></Pressable> : null}
  </Screen>
}

const local = StyleSheet.create({
  readAll: { minHeight: 44, justifyContent: 'center' },
  readAllText: { ...typography.caption, color: colors.primary },
  retry: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: colors.primarySoft },
  retryText: { ...typography.label, color: colors.primary },
  toast: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: colors.successBackground },
  toastText: { ...typography.label, color: colors.success },
  tabs: { flexDirection: 'row', gap: 8, padding: 4, borderRadius: 10, backgroundColor: colors.surface },
  tab: { flex: 1, minHeight: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  active: { backgroundColor: colors.primary },
  activeText: { ...typography.label, color: colors.primaryForeground },
  notification: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  unread: { backgroundColor: colors.primarySoft, borderColor: colors.primarySoft },
  icon: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.successBackground, justifyContent: 'center', alignItems: 'center' },
  warning: { backgroundColor: colors.warningBackground },
  message: { ...typography.label, fontSize: 12, lineHeight: 18, fontFamily: 'BeVietnamPro-SemiBold', color: colors.text },
  description: { ...typography.caption, fontSize: 10, color: colors.textMuted },
  date: { ...typography.caption, fontSize: 9, color: colors.textMuted, marginTop: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary, marginTop: 3 },
})
