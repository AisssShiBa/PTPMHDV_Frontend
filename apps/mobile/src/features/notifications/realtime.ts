import { io, type Socket } from 'socket.io-client'
import axios from 'axios'
import { normalizeAxiosError, unwrap, type ApiResponse } from '@finvault/api-client'
import { api } from '../../lib/api'
import type { NotificationDto } from './notification.schema'
import { ApiError } from '@finvault/api-client'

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
  private readonly seen = new Set<string>()
  private terminalAuthError = false

  constructor(private readonly options: RealtimeOptions) {}

  async connect(): Promise<void> {
    if (this.socket !== null) return
    this.stopped = false
    this.terminalAuthError = false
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
            const ticket = unwrap(response.data).ticket
            if (!ticket) callback({ ticket: '' })
            else callback({ ticket })
          } catch (error: unknown) {
            callback({ ticket: '' })
            const normalized = axios.isAxiosError(error) ? normalizeAxiosError(error) : error
            if (normalized instanceof ApiError &&
                (normalized.status === 429 || normalized.status === 401 || normalized.status === 403 ||
                  normalized.code === 'RATE_LIMITED' || normalized.code === 'DEVICE_REVOKED')) {
              this.terminalAuthError = true
              const reconnectionOptions = this.socket?.io.opts as { reconnection?: boolean } | undefined
              if (reconnectionOptions) reconnectionOptions.reconnection = false
            }
            this.options.onError?.(normalized)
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
        if (typeof notification.id !== 'string') return
        const key = notificationDedupeKey(notification)
        if (this.seen.has(key)) return
        this.seen.add(key)
        if (this.seen.size > 500) {
          const oldest = this.seen.values().next().value
          if (typeof oldest === 'string') this.seen.delete(oldest)
        }
        this.options.onNotification(notification)
      })
      this.socket.on('connect_error', (error: unknown) => this.options.onError?.(error))
    } catch (error: unknown) {
      if (axios.isAxiosError(error)) this.options.onError?.(normalizeAxiosError(error))
      else this.options.onError?.(error)
    }
  }

  disconnect(): void {
    this.stopped = true
    this.terminalAuthError = false
    this.socket?.removeAllListeners()
    this.socket?.off()
    this.socket?.disconnect()
    this.socket = null
    this.seen.clear()
  }
}
