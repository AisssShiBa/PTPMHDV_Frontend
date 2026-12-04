import axios from 'axios'
import { ApiError, normalizeAxiosError, unwrap, type ApiResponse } from '@finvault/api-client'
import { api } from '../../lib/api'
import { errorMessage } from '../../lib/errors'
import { parseNotificationPage, type NotificationPageDto } from './notification.schema'

export async function listNotifications(page = 1, limit = 10): Promise<NotificationPageDto> {
  try {
    const response = await api.http.get<ApiResponse<unknown>>('/notifications/me', { params: { page, limit } })
    return parseNotificationPage(unwrap(response.data))
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  try {
    await api.http.patch<ApiResponse<unknown>>(`/notifications/${encodeURIComponent(id)}/read`)
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}

export async function markAllNotificationsRead(): Promise<void> {
  try {
    await api.http.patch<ApiResponse<unknown>>('/notifications/me/read-all')
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}

export function describeNotificationError(error: unknown): string {
  if (error instanceof ApiError) return errorMessage(error)
  return errorMessage(error)
}
