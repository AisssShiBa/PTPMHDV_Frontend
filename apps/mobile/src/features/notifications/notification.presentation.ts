import { colors } from '../../theme/tokens'
import type { NotificationDto } from './notification.schema'

export type NotificationPresentation = {
  label: string
  icon: 'wallet' | 'account' | 'payment' | 'warning'
  color: string
  background: string
}

export function mapNotificationType(type: string): NotificationPresentation {
  if (type === 'TOPUP_SUCCEEDED' || type === 'WALLET_CREDITED') {
    return { label: 'Nạp tiền ví', icon: 'wallet', color: colors.success, background: colors.successBackground }
  }
  if (type === 'KYC_APPROVED' || type === 'KYC_REJECTED' || type === 'KYC_TIER_CHANGED') {
    return { label: 'Tài khoản', icon: 'account', color: colors.primary, background: colors.primarySoft }
  }
  if (type.includes('PAYMENT') || type.includes('UTILITY') || type.includes('CASHOUT') || type.includes('MERCHANT')) {
    return { label: 'Thanh toán', icon: 'payment', color: colors.primary, background: colors.primarySoft }
  }
  if (type.includes('FAILED') || type.includes('REFUND_FAILED')) {
    return { label: 'Cảnh báo', icon: 'warning', color: colors.warning, background: colors.warningBackground }
  }
  return { label: 'Thông báo', icon: 'account', color: colors.textMuted, background: colors.primarySoft }
}

export function formatVietnamDateParts(createdAtIso: string): {
  dateKey: string
  dateLabel: string
  timeLabel: string
  fullTimeLabel: string
} | null {
  const ms = Date.parse(createdAtIso)
  if (!Number.isFinite(ms)) return null
  const shifted = new Date(ms + 7 * 60 * 60 * 1000)
  const pad = (value: number) => String(value).padStart(2, '0')
  const year = String(shifted.getUTCFullYear())
  const month = pad(shifted.getUTCMonth() + 1)
  const day = pad(shifted.getUTCDate())
  const hours = pad(shifted.getUTCHours())
  const minutes = pad(shifted.getUTCMinutes())
  return {
    dateKey: `${year}-${month}-${day}`,
    dateLabel: `${day}/${month}/${year}`,
    timeLabel: `${hours}:${minutes}`,
    fullTimeLabel: `${hours}:${minutes} · ${day}/${month}/${year}`,
  }
}

export function formatNotificationRelativeTime(createdAtIso: string, now = Date.now()): string {
  const ms = Date.parse(createdAtIso)
  if (!Number.isFinite(ms)) return 'Thời gian không xác định'
  const diffMinutes = Math.max(0, Math.floor((now - ms) / 60000))
  if (diffMinutes < 60) return diffMinutes <= 1 ? 'Vừa xong' : `${diffMinutes} phút trước`
  const vietnamNow = new Date(now + 7 * 60 * 60 * 1000)
  const vietnamCreated = new Date(ms + 7 * 60 * 60 * 1000)
  const nowDay = Date.UTC(vietnamNow.getUTCFullYear(), vietnamNow.getUTCMonth(), vietnamNow.getUTCDate())
  const createdDay = Date.UTC(vietnamCreated.getUTCFullYear(), vietnamCreated.getUTCMonth(), vietnamCreated.getUTCDate())
  const dayDiff = Math.floor((nowDay - createdDay) / 86400000)
  if (dayDiff === 1) return 'Hôm qua'
  return formatVietnamDateParts(createdAtIso)?.dateLabel ?? 'Thời gian không xác định'
}

export function mergeByDedupe(items: readonly NotificationDto[], incoming: readonly NotificationDto[]): NotificationDto[] {
  const seen = new Set(items.map((item) => item.eventId?.trim() || item.id))
  const result = [...items]
  for (const item of incoming) {
    const key = item.eventId?.trim() || item.id
    if (!seen.has(key)) {
      seen.add(key)
      result.push(item)
    }
  }
  return result
}
