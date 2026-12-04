import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { Clock3, MonitorSmartphone, ShieldCheck } from 'lucide-react-native'
import { Button } from '../../components/Button'
import { Screen } from '../../components/Screen'
import { ScreenHeader } from '../../components/ScreenHeader'
import type { ScaffoldNavigation } from '../../lib/featureScaffold'
import { colors, radii, sizes, spacing, typography } from '../../theme/tokens'
import { getOrCreateDeviceId, listDevices, registerDevice, revokeDevice } from './devices.adapter'
import type { NotificationDeviceDto } from './devices.schema'
import {
  deviceErrorMessage,
  getDeviceRowPresentation,
  getDevicePlatform,
  getDeviceScreenState,
  getDeviceLabel,
  canRevokeDevice,
  revokeWithRollback,
  shortenDeviceId,
  splitDevices,
} from './devices.presentation'

export function DevicesScreen({ ...navigation }: ScaffoldNavigation) {
  const [devices, setDevices] = useState<NotificationDeviceDto[]>([])
  const [currentDeviceId, setCurrentDeviceId] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [revokingId, setRevokingId] = useState<string | null>(null)
  const mounted = useRef(true)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const localDeviceId = await getOrCreateDeviceId()
      let nextDevices = await listDevices()
      if (!mounted.current) return
      if (!nextDevices.some((device) => device.deviceId === localDeviceId)) {
        await registerDevice(localDeviceId, getDevicePlatform(Platform.OS))
        nextDevices = await listDevices()
      }
      if (!mounted.current) return
      setCurrentDeviceId(localDeviceId)
      setDevices(nextDevices)
    } catch (error) {
      if (mounted.current) setLoadError(deviceErrorMessage(error))
    } finally {
      if (mounted.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    mounted.current = true
    void Promise.resolve().then(() => {
      if (active) return load()
    })
    return () => {
      active = false
      mounted.current = false
    }
  }, [load])

  const requestRevoke = (device: NotificationDeviceDto) => {
    Alert.alert(
      'Thu hồi thiết bị',
      `Bạn có chắc muốn thu hồi ${getDeviceLabel(device.platform)} ${shortenDeviceId(device.deviceId)}?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Thu hồi thiết bị',
          style: 'destructive',
          onPress: () => void performRevoke(device.id),
        },
      ],
    )
  }

  const performRevoke = async (id: string) => {
    if (revokingId) return
    setRevokingId(id)
    setActionError('')
    const outcome = await revokeWithRollback(devices, id, revokeDevice, setDevices)
    if (outcome.error) setActionError(deviceErrorMessage(outcome.error))
    setRevokingId(null)
  }

  const groups = splitDevices(devices, currentDeviceId)
  const screenHeader = <ScreenHeader title="Thiết bị đã đăng nhập" onBack={navigation.onBack} centered={Boolean(navigation.onBack)} />
  const screenState = getDeviceScreenState({ loading, hasDevices: devices.length > 0, error: loadError })

  if (screenState === 'loading') {
    return (
      <Screen header={screenHeader} contentContainerStyle={styles.content} testID="devices-loading">
        <View accessible accessibilityLabel="Đang tải danh sách thiết bị" accessibilityState={{ busy: true }} style={styles.list}>
          {[0, 1, 2].map((item) => <DeviceSkeleton key={item} />)}
        </View>
      </Screen>
    )
  }

  if (screenState === 'error') {
    return (
      <Screen header={screenHeader} contentContainerStyle={styles.content} testID="devices-error">
        <View style={styles.emptyCard}>
          <Text accessibilityRole="alert" style={styles.error}>{loadError}</Text>
          <Button label="Thử lại" onPress={() => void load()} />
        </View>
      </Screen>
    )
  }

  return (
    <Screen
      header={screenHeader}
      contentContainerStyle={styles.content}
      testID="devices-screen"
      footer={<View style={styles.footer}><Button label="Làm mới danh sách" variant="secondary" loading={loading} loadingLabel="Đang làm mới…" onPress={() => void load()} /></View>}
    >
      {actionError ? <Text accessibilityRole="alert" style={styles.error}>{actionError}</Text> : null}
      {loadError ? <Text accessibilityRole="alert" style={styles.error}>{loadError}</Text> : null}
      {devices.length === 0 ? (
        <View style={styles.emptyCard}>
          <MonitorSmartphone size={30} color={colors.textMuted} />
          <Text style={styles.title}>Chưa có thiết bị nào</Text>
          <Text style={styles.muted}>Thiết bị này sẽ được đăng ký khi bạn đăng nhập.</Text>
        </View>
      ) : (
        <View style={styles.list}>
          <View style={styles.sectionHeader}>
            <ShieldCheck size={18} color={colors.primary} />
            <Text style={styles.sectionTitle}>Thiết bị hiện tại</Text>
          </View>
          {groups.current ? <DeviceRow device={groups.current} current /> : (
            <View style={styles.emptyCard}><Text style={styles.muted}>Không tìm thấy mã thiết bị hiện tại trong danh sách.</Text></View>
          )}
          {groups.others.length > 0 ? (
            <>
              <Text style={styles.sectionTitle}>Thiết bị khác ({groups.others.length})</Text>
              {groups.others.map((device) => (
                <DeviceRow
                  key={device.id}
                  device={device}
                  revoking={revokingId === device.id}
                  onRevoke={() => requestRevoke(device)}
                />
              ))}
            </>
          ) : null}
        </View>
      )}
    </Screen>
  )
}

function DeviceRow({ device, current, revoking, onRevoke }: {
  device: NotificationDeviceDto
  current?: boolean
  revoking?: boolean
  onRevoke?: () => void
}) {
  const display = getDeviceRowPresentation(device, Boolean(current))
  return (
    <View style={styles.deviceCard}>
      <View style={styles.row}>
        <View style={styles.icon}><MonitorSmartphone size={20} color={colors.primary} /></View>
        <View style={styles.deviceDetails}>
          <View style={styles.row}>
            <Text style={styles.deviceName}>{display.platformLabel}</Text>
            {display.isCurrent ? <Text style={styles.currentBadge}>Thiết bị này</Text> : null}
          </View>
          <Text selectable style={styles.deviceId}>Mã thiết bị: {display.deviceIdLabel}</Text>
          <View style={styles.activity}>
            <Clock3 size={13} color={colors.textMuted} />
            <Text style={styles.muted}>Hoạt động: {display.lastSeenLabel}</Text>
          </View>
        </View>
      </View>
      {canRevokeDevice(Boolean(current)) && onRevoke ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: Boolean(revoking) }}
          disabled={revoking}
          onPress={onRevoke}
          style={({ pressed }) => [styles.revokeButton, pressed && styles.pressed, revoking && styles.disabled]}
        >
          {revoking ? <ActivityIndicator size="small" color={colors.error} /> : <Text style={styles.revokeText}>Thu hồi thiết bị</Text>}
        </Pressable>
      ) : null}
    </View>
  )
}

function DeviceSkeleton() {
  return (
    <View style={styles.deviceCard}>
      <View style={styles.skeletonIcon} />
      <View style={styles.skeletonDetails}>
        <View style={[styles.skeletonLine, styles.skeletonLong]} />
        <View style={[styles.skeletonLine, styles.skeletonMedium]} />
        <View style={[styles.skeletonLine, styles.skeletonShort]} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: spacing.lg },
  list: { gap: spacing.md },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sectionTitle: { ...typography.sectionTitle, color: colors.text },
  deviceCard: { backgroundColor: colors.surface, borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: { width: 42, height: 42, borderRadius: radii.control, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  deviceDetails: { flex: 1, gap: spacing.xs },
  deviceName: { ...typography.label, color: colors.text },
  currentBadge: { ...typography.caption, color: colors.primary, backgroundColor: colors.primarySoft, borderRadius: radii.pill, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  deviceId: { ...typography.caption, color: colors.textMuted },
  activity: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  muted: { ...typography.caption, color: colors.textMuted },
  revokeButton: { minHeight: sizes.minimumTouchTarget, borderWidth: 1, borderColor: colors.error, borderRadius: radii.control, alignItems: 'center', justifyContent: 'center' },
  revokeText: { ...typography.label, color: colors.error },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
  emptyCard: { alignItems: 'center', backgroundColor: colors.surface, borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, gap: spacing.md, padding: spacing.xl },
  title: { ...typography.sectionTitle, color: colors.text },
  error: { ...typography.body, color: colors.error },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.background },
  skeletonIcon: { width: 42, height: 42, borderRadius: radii.control, backgroundColor: colors.disabled },
  skeletonDetails: { flex: 1, gap: spacing.sm },
  skeletonLine: { height: 12, borderRadius: radii.small, backgroundColor: colors.disabled },
  skeletonLong: { width: '65%' },
  skeletonMedium: { width: '48%' },
  skeletonShort: { width: '35%' },
})
