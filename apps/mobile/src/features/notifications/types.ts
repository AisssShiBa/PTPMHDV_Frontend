export type NotificationItem = { id: string; eventId?: string | null; userId: string; type: string; message: string; read: boolean; createdAt: string }
export type NotificationSnapshot = { notifications: NotificationItem[]; unreadCount: number; pagination: { page: number; limit: number; total: number; totalPages: number } }
export type NotificationsView = 'list'
