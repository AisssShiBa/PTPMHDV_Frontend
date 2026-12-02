import { useCallback, useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { api } from '../../lib/api'
import { errorMessage } from '../../lib/errors'

type Summary = { owner: string | null; unreadCount: number | null; error: string }

export function useNotificationSummary(userId: string | null) {
  const [summary, setSummary] = useState<Summary>({ owner: null, unreadCount: null, error: '' })

  const refresh = useCallback(async () => {
    if (!userId) return
    try {
      const result = await api.notifications.list<{ unreadCount: number }>()
      setSummary({ owner: userId, unreadCount: result.unreadCount, error: '' })
    } catch (error: unknown) {
      setSummary({ owner: userId, unreadCount: null, error: errorMessage(error) })
    }
  }, [userId])

  useEffect(() => {
    const timeout = setTimeout(() => { void refresh() }, 0)
    return () => clearTimeout(timeout)
  }, [refresh])

  useEffect(() => {
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') void refresh()
    }, 60_000)
    return () => clearInterval(interval)
  }, [refresh])

  const current = userId !== null && summary.owner === userId
  return {
    unreadCount: current ? summary.unreadCount : null,
    errorMessage: current ? summary.error : '',
    refresh,
  }
}

export { NotificationsScreen } from './NotificationsScreen'
export { useNotificationsPreview } from './useNotificationsPreview'
export { notificationsViews } from './fixtures'
export type { NotificationsView } from './types'
export type { NotificationSnapshot, NotificationItem } from './types'
export { useNotifications } from './useNotifications'
export { NotificationRealtime, notificationDedupeKey } from './realtime'
export { mapNotificationType, formatVietnamDateParts, formatNotificationRelativeTime, mergeByDedupe } from './notification.presentation'
