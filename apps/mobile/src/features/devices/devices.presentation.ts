import type { NotificationDeviceDto } from './devices.schema'

export function getDevicePlatform(os: string): NotificationDeviceDto['platform'] {
  if (os === 'ios') return 'IOS'
  if (os === 'web') return 'WEB'
  return 'ANDROID'
}

export function getDeviceLabel(platform: NotificationDeviceDto['platform']): string {
  if (platform === 'ANDROID') return 'Android'
  if (platform === 'IOS') return 'iPhone'
  return 'Web'
}

export function shortenDeviceId(deviceId: string): string {
  if (deviceId.length <= 8) return '••••'
  return `${deviceId.slice(0, 4)}…${deviceId.slice(-4)}`
}

export function formatLastSeen(lastSeenAt: string | null | undefined, now = Date.now()): string {
  if (!lastSeenAt) return 'Chưa ghi nhận hoạt động'
  const timestamp = Date.parse(lastSeenAt)
  if (!Number.isFinite(timestamp)) return 'Chưa ghi nhận hoạt động'

  const elapsed = Math.max(0, now - timestamp)
  if (elapsed < 60_000) return 'Vừa xong'
  if (elapsed < 60 * 60_000) return `${Math.floor(elapsed / 60_000)} phút trước`
  if (elapsed < 24 * 60 * 60_000) return `${Math.floor(elapsed / (60 * 60_000))} giờ trước`

  const dateParts = (value: number) => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(value)
    return Object.fromEntries(parts.map((part) => [part.type, part.value]))
  }
  const today = dateParts(now)
  const activityDate = dateParts(timestamp)
  const dateKey = (parts: Record<string, string>) =>
    Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day))
  const daysAgo = (dateKey(today) - dateKey(activityDate)) / 86_400_000
  const time = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
  }).format(timestamp)

  if (daysAgo === 1) return `Hôm qua · ${time}`
  return `${new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(timestamp)} · ${time}`
}

export function splitDevices(
  devices: readonly NotificationDeviceDto[],
  currentDeviceId: string,
): { current: NotificationDeviceDto | null; others: NotificationDeviceDto[] } {
  const current = devices.find((device) => device.deviceId === currentDeviceId) ?? null
  return {
    current,
    others: devices.filter((device) => device.deviceId !== currentDeviceId),
  }
}

export function canRevokeDevice(isCurrent: boolean): boolean {
  return !isCurrent
}

export function getDeviceRowPresentation(
  device: NotificationDeviceDto,
  isCurrent: boolean,
  now = Date.now(),
): {
  platformLabel: string
  deviceIdLabel: string
  lastSeenLabel: string
  isCurrent: boolean
} {
  return {
    platformLabel: getDeviceLabel(device.platform),
    deviceIdLabel: shortenDeviceId(device.deviceId),
    lastSeenLabel: formatLastSeen(device.lastSeenAt, now),
    isCurrent,
  }
}

export function getDeviceScreenState(input: {
  loading: boolean
  hasDevices: boolean
  error: string
}): 'loading' | 'error' | 'empty' | 'list' {
  if (input.loading && !input.hasDevices) return 'loading'
  if (input.error && !input.hasDevices) return 'error'
  if (!input.hasDevices) return 'empty'
  return 'list'
}

export function deviceErrorMessage(error: unknown): string {
  const code = error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    ? error.code
    : ''
  const status = error && typeof error === 'object' && 'status' in error && typeof error.status === 'number'
    ? error.status
    : undefined

  if (code === 'DEVICE_LIMIT_REACHED') return 'Đã đạt giới hạn 10 thiết bị. Hãy thu hồi một thiết bị khác rồi thử lại.'
  if (status === 403 || code === 'FORBIDDEN') return 'Bạn không có quyền thu hồi thiết bị này.'
  if (status === 404 || code === 'NOT_FOUND') return 'Thiết bị không còn trong danh sách. Hãy làm mới để kiểm tra lại.'
  return 'Không thể tải hoặc cập nhật danh sách thiết bị. Vui lòng thử lại.'
}

export async function revokeWithRollback(
  devices: NotificationDeviceDto[],
  deviceId: string,
  revoke: (id: string) => Promise<unknown>,
  updateDevices?: (nextDevices: NotificationDeviceDto[]) => void,
): Promise<{ devices: NotificationDeviceDto[]; error: unknown | null }> {
  const nextDevices = devices.filter((device) => device.id !== deviceId)
  updateDevices?.(nextDevices)
  try {
    await revoke(deviceId)
    return { devices: nextDevices, error: null }
  } catch (error) {
    updateDevices?.(devices)
    return { devices, error }
  }
}
