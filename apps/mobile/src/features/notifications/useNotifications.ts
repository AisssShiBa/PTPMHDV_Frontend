import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import type { NotificationDto, NotificationPageDto } from './notification.schema'
import { listNotifications, markAllNotificationsRead, markNotificationRead } from './notifications.adapter'
import { notificationDedupeKey } from './realtime'

export function useNotifications(userId: string | null) {
  const [page, setPage] = useState<NotificationPageDto | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [pageNumber, setPageNumber] = useState(1)
  const seen = useRef(new Set<string>())

  const load = useCallback(async (targetPage = 1) => {
    if (!userId) return
    setLoading(true)
    setError('')
    try {
      const result = await listNotifications(targetPage, 10)
      setPage((current) => targetPage > 1 && current
        ? {
            ...result,
            notifications: [...current.notifications, ...result.notifications.filter((item) =>
              !current.notifications.some((existing) => existing.id === item.id)
            )],
          }
        : result)
      setPageNumber(targetPage)
      for (const item of result.notifications) seen.current.add(notificationDedupeKey(item as NotificationDto))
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
  }, [load, userId])

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && userId) void load(pageNumber)
    })
    return () => subscription.remove()
  }, [load, pageNumber, userId])

  const markRead = useCallback(async (id: string) => {
    try {
      await markNotificationRead(id)
      await load(pageNumber)
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'Không thể đánh dấu đã đọc.')
    }
  }, [load, pageNumber])

  const markAllRead = useCallback(async () => {
    try {
      await markAllNotificationsRead()
      await load(pageNumber)
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'Không thể đánh dấu đã đọc.')
    }
  }, [load, pageNumber])

  return {
    page,
    loading,
    error,
    hasMore: Boolean(page && page.pagination.page < page.pagination.totalPages),
    loadMore: () => { if (page && page.pagination.page < page.pagination.totalPages) void load(page.pagination.page + 1) },
    retry: () => void load(pageNumber),
    markRead,
    markAllRead,
  }
}
