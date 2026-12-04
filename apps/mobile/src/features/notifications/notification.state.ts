import type { NotificationDto, NotificationPageDto } from './notification.schema'

export function notificationDedupeKey(item: NotificationDto): string {
  return item.eventId?.trim() || item.id
}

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

export async function reconcileMarkRead(params: {
  id: string
  previous: NotificationPageDto
  markRead: (id: string) => Promise<void>
  refetch: () => Promise<NotificationPageDto>
}): Promise<NotificationPageDto> {
  try {
    await params.markRead(params.id)
    return await params.refetch()
  } catch {
    return params.previous
  }
}

export async function reconcileMarkAllRead(params: {
  previous: NotificationPageDto
  markAllRead: () => Promise<void>
  refetch: () => Promise<NotificationPageDto>
}): Promise<NotificationPageDto> {
  try {
    await params.markAllRead()
    const server = await params.refetch()
    return { ...server, unreadCount: 0, notifications: server.notifications.map((item) => ({ ...item, read: true })) }
  } catch {
    return params.previous
  }
}
