import { describe, expect, it } from 'vitest'
import { formatNotificationRelativeTime, formatVietnamDateParts, mapNotificationType } from './notification.presentation'

describe('notification presentation', () => {
  it('maps known and unknown types', () => {
    expect(mapNotificationType('TOPUP_SUCCEEDED').label).toBe('Nạp tiền ví')
    expect(mapNotificationType('MYSTERY_EVENT').label).toBe('Thông báo')
  })

  it('formats Vietnam date parts', () => {
    const result = formatVietnamDateParts('2026-12-02T12:00:00Z')
    expect(result?.dateLabel).toBe('02/12/2026')
  })

  it('formats just now, yesterday and absolute date', () => {
    const now = Date.parse('2026-12-02T12:30:00Z')
    expect(formatNotificationRelativeTime('2026-12-02T12:20:00Z', now)).toBe('10 phút trước')
    expect(formatNotificationRelativeTime('2026-12-01T12:20:00Z', now)).toBe('Hôm qua')
    expect(formatNotificationRelativeTime('2026-11-20T12:20:00Z', now)).toBe('20/11/2026')
  })
})
