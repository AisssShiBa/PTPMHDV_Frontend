import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import type { NotificationDto, NotificationPageDto } from './notification.schema'
import { listNotifications, markAllNotificationsRead, markNotificationRead } from './notifications.adapter'
import { notificationDedupeKey } from './realtime'

export function mergeNotificationPages(
  existing: NotificationDto[],
  incoming: NotificationDto[],
): NotificationDto[] {
  const seen = new Set(existing.map(notificationDedupeKey))
  const merged = [...existing]
  for (const item of incoming) {
    const key = notificationDedupeKey(item)
    if (!seen.has(key) && !merged.some((entry) => entry.id === item.id)) {
      seen.add(key)
      merged.push(item)
    }
  }
  return merged
}

export function markNotificationReadInPage(
  page: NotificationPageDto,
  id: string,
): NotificationPageDto {
  const target = page.notifications.find((item) => item.id === id)
  if (!target || target.read) return page
  return {
    ...page,
    notifications: page.notifications.map((item) => item.id === id ? { ...item, read: true } : item),
    unreadCount: Math.max(0, page.unreadCount - 1),
  }
}

export function markAllNotificationsReadInPage(page: NotificationPageDto): NotificationPageDto {
  return {
    ...page,
    notifications: page.notifications.map((item) => ({ ...item, read: true })),
    unreadCount: 0,
  }
}

export function useNotifications(userId: string | null, refreshRevision?: number) {
  const [page, setPage] = useState<NotificationPageDto | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [pageNumber, setPageNumber] = useState(1)
  const [newNotificationToast, setNewNotificationToast] = useState('')
  const seen = useRef(new Set<string>())
  const initialized = useRef(false)

  useEffect(() => {
    const timeout = setTimeout(() => {
      setPage(null)
      setPageNumber(1)
      setError('')
      seen.current.clear()
      initialized.current = false
      setNewNotificationToast('')
    }, 0)
    return () => clearTimeout(timeout)
  }, [userId])

  const load = useCallback(async (targetPage = 1) => {
    if (!userId) return
    setLoading(true)
    setError('')
    try {
      const result = await listNotifications(targetPage, 10)
      setPage((current) => targetPage > 1 && current
        ? { ...result, notifications: mergeNotificationPages(current.notifications, result.notifications) }
        : result)
      setPageNumber(targetPage)
      let hasNew = false
      for (const item of result.notifications) {
        const key = notificationDedupeKey(item as NotificationDto)
        if (!seen.current.has(key)) {
          seen.current.add(key)
          if (targetPage === 1) hasNew = true
        }
      }
      if (targetPage === 1 && initialized.current && hasNew) {
        setNewNotificationToast('Có thông báo mới')
      }
      if (targetPage === 1) initialized.current = true
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'Không thể tải thông báo.')
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    if (!userId) return
    const timeout = setTimeout(() => { void load(1) }, 0)
    return () => clearTimeout(timeout)
  }, [load, userId, refreshRevision])

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && userId) void load(pageNumber)
    })
    return () => subscription.remove()
  }, [load, pageNumber, userId])

  const markRead = useCallback(async (id: string) => {
    const previous = page
    try {
      await markNotificationRead(id)
      setPage((current) => current ? markNotificationReadInPage(current, id) : current)
      const server = await listNotifications(1, 10)
      setPage((current) => current
        ? { ...server, notifications: mergeNotificationPages(current.notifications, server.notifications), unreadCount: server.unreadCount }
        : server)
    } catch (caught: unknown) {
      setPage(previous)
      setError(caught instanceof Error ? caught.message : 'Không thể đánh dấu đã đọc.')
    }
  }, [page])

  const markAllRead = useCallback(async () => {
    const previous = page
    try {
      await markAllNotificationsRead()
      setPage((current) => current ? markAllNotificationsReadInPage(current) : current)
      const server = await listNotifications(1, 10)
      setPage((current) => current
        ? { ...server, notifications: current.notifications.map((item) => ({ ...item, read: true })), unreadCount: 0 }
        : server)
    } catch (caught: unknown) {
      setPage(previous)
      setError(caught instanceof Error ? caught.message : 'Không thể đánh dấu đã đọc.')
    }
  }, [page])

  return {
    page,
    loading,
    error,
    hasMore: Boolean(page && page.pagination.page < page.pagination.totalPages),
    loadMore: () => { if (page && page.pagination.page < page.pagination.totalPages) void load(page.pagination.page + 1) },
    retry: () => void load(pageNumber),
    markRead,
    markAllRead,
    newNotificationToast,
  }
}
