import { describe, expect, it } from 'vitest'
import { ContractError, parseNotificationPage } from './notification.schema'

describe('notification contract', () => {
  it('parses a valid page', () => {
    const page = parseNotificationPage({
      notifications: [{
        id: 'n1',
        eventId: 'event-1',
        userId: 'u1',
        type: 'UTILITY_SUCCEEDED',
        message: 'Thanh toán thành công',
        read: false,
        createdAt: '2026-12-02T12:00:00Z',
      }],
      unreadCount: 1,
      pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
    })
    expect(page.unreadCount).toBe(1)
  })

  it('rejects missing fields', () => {
    expect(() => parseNotificationPage({ notifications: [], unreadCount: 0 })).toThrowError(ContractError)
  })
})
