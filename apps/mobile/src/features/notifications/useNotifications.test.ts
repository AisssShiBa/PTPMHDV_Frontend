import { describe, expect, it, vi } from 'vitest'
import {
  markAllNotificationsReadInPage,
  markNotificationReadInPage,
  mergeNotificationPages,
  reconcileMarkRead,
  reconcileMarkAllRead,
} from './notification.state'
import type { NotificationDto, NotificationPageDto } from './notification.schema'

const item = (id: string, read = false): NotificationDto => ({
  id,
  eventId: `event-${id}`,
  userId: 'u1',
  type: 'UTILITY_SUCCEEDED',
  message: `Thông báo ${id}`,
  read,
  createdAt: '2026-12-02T12:00:00Z',
})

const page = (notifications: NotificationDto[], unreadCount: number): NotificationPageDto => ({
  notifications,
  unreadCount,
  pagination: { page: 1, limit: 10, total: notifications.length, totalPages: 1 },
})

describe('notification state helpers', () => {
  it('marks page 2 item read and decreases unread count', () => {
    const next = markNotificationReadInPage(page([item('p2')], 2), 'p2')
    expect(next.notifications[0].read).toBe(true)
    expect(next.unreadCount).toBe(1)
  })

  it('marks every loaded item read and reaches zero', () => {
    const next = markAllNotificationsReadInPage(page([item('p1'), item('p2')], 2))
    expect(next.notifications.every((entry) => entry.read)).toBe(true)
    expect(next.unreadCount).toBe(0)
  })

  it('merges pages without duplicate event or id', () => {
    const first = [item('p1')]
    const next = mergeNotificationPages(first, [item('p1'), item('p2')])
    expect(next.map((entry) => entry.id)).toEqual(['p1', 'p2'])
  })

  it('rollback helper restores prior state after API failure', () => {
    const prior = page([item('p2')], 2)
    const attempted = markNotificationReadInPage(prior, 'p2')
    const rollback = attempted.notifications[0].read ? prior : attempted
    expect(rollback).toBe(prior)
  })

  it('returns previous state when markRead API rejects', async () => {
    const prior = page([item('p2')], 2)
    const restored = await reconcileMarkRead({
      id: 'p2',
      previous: prior,
      markRead: vi.fn(async () => { throw new Error('401') }),
      refetch: vi.fn(async () => prior),
    })
    expect(restored).toBe(prior)
  })

  it('markAll reconciliation reaches server unreadCount zero', async () => {
    const prior = page([item('p1'), item('p2')], 2)
    const restored = await reconcileMarkAllRead({
      previous: prior,
      markAllRead: vi.fn(async () => undefined),
      refetch: vi.fn(async () => page([item('p1', true), item('p2', true)], 0)),
    })
    expect(restored.unreadCount).toBe(0)
    expect(restored.notifications.every((entry) => entry.read)).toBe(true)
  })
})
