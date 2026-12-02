import { io, type Socket } from 'socket.io-client'
import axios from 'axios'
import { normalizeAxiosError, unwrap, type ApiResponse } from '@finvault/api-client'
import { api } from '../../lib/api'
import type { NotificationDto } from './notification.schema'

export function getNotificationSocketOrigin(baseUrl: string): string {
  return baseUrl.replace(/\/api\/?$/, '')
}

export function notificationDedupeKey(notification: NotificationDto): string {
  return notification.eventId?.trim() || notification.id
}

export interface RealtimeOptions {
  baseUrl: string
  deviceId?: string
  onNotification: (notification: NotificationDto) => void
  onError?: (error: unknown) => void
}

export class NotificationRealtime {
  private socket: Socket | null = null
  private stopped = false

  constructor(private readonly options: RealtimeOptions) {}

  async connect(): Promise<void> {
    if (this.socket?.connected || this.stopped) return
    try {
      this.socket = io(getNotificationSocketOrigin(this.options.baseUrl), {
        path: '/socket.io',
        transports: ['websocket'],
        auth: async (callback) => {
          try {
            const params = this.options.deviceId ? { deviceId: this.options.deviceId } : undefined
            const response = await api.http.get<ApiResponse<{ ticket: string; expiresAt: string }>>(
              '/notifications/socket-ticket',
              { params }
            )
            callback({ ticket: unwrap(response.data).ticket })
          } catch (error: unknown) {
            if (axios.isAxiosError(error)) this.options.onError?.(normalizeAxiosError(error))
            else this.options.onError?.(error)
          }
        },
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 30000,
        reconnectionAttempts: 10,
      })
      this.socket.on('notification:new', (raw: unknown) => {
        if (!raw || typeof raw !== 'object') return
        const notification = raw as NotificationDto
        if (typeof notification.id === 'string') this.options.onNotification(notification)
      })
      this.socket.on('connect_error', (error: unknown) => this.options.onError?.(error))
    } catch (error: unknown) {
      if (axios.isAxiosError(error)) this.options.onError?.(normalizeAxiosError(error))
      else this.options.onError?.(error)
    }
  }

  disconnect(): void {
    this.stopped = true
    this.socket?.removeAllListeners()
    this.socket?.disconnect()
    this.socket = null
  }
}
