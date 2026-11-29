import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { errorMessage } from '../../lib/errors'

type Summary = { owner: string | null; unreadCount: number | null; error: string }

export function useNotificationSummary(userId: string | null) {
  const [summary, setSummary] = useState<Summary>({ owner: null, unreadCount: null, error: '' })

  useEffect(() => {
    if (!userId) return
    let active = true
    void api.notifications.list<{ unreadCount: number }>().then((result) => {
      if (active) setSummary({ owner: userId, unreadCount: result.unreadCount, error: '' })
    }).catch((error: unknown) => {
      if (active) setSummary({ owner: userId, unreadCount: null, error: errorMessage(error) })
    })
    return () => { active = false }
  }, [userId])

  const current = userId !== null && summary.owner === userId
  return {
    unreadCount: current ? summary.unreadCount : null,
    errorMessage: current ? summary.error : '',
  }
}

export { NotificationsScreen } from './NotificationsScreen'
export { useNotificationsPreview } from './useNotificationsPreview'
export { notificationsViews } from './fixtures'
export type { NotificationsView } from './types'
export type { NotificationSnapshot, NotificationItem } from './types'
