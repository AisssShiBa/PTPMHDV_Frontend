import { useState } from 'react'
import { useFeatureScaffold } from '../../lib/featureScaffold'
import { notificationsPages, notificationsFixture } from './fixtures'
import type { NotificationsView } from './types'

// TODO(api): map the verified backend response to the same screen model.
export function useNotificationsPreview(view: NotificationsView) {
  const model = useFeatureScaffold(notificationsPages, view)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set())
  const items = notificationsFixture.notifications.map((item) => ({ ...item, dateLabel: item.createdAt.slice(0, 10).split('-').reverse().join('/'), read: item.read || readIds.has(item.id) }))
  return {
    ...model, unreadOnly, setUnreadOnly,
    totalCount: items.length,
    items: items.filter((item) => !unreadOnly || !item.read),
    unreadCount: items.filter((item) => !item.read).length,
    // Local preview only: no read receipt or notification mutation is sent.
    markRead: (id: string) => setReadIds((current) => new Set([...current, id])),
    markAllRead: () => setReadIds(new Set(items.map((item) => item.id))),
  }
}
