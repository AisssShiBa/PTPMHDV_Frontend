import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockState = vi.hoisted(() => {
  const sockets: Array<{
    io: { opts: { reconnection: boolean } }
    handlers: Map<string, (value: unknown) => void>
    auth: ((callback: (value: { ticket: string }) => void) => void) | null
    removeAllListeners: ReturnType<typeof vi.fn>
    off: ReturnType<typeof vi.fn>
    disconnect: ReturnType<typeof vi.fn>
  }> = []
  return { sockets }
})

vi.mock('socket.io-client', () => ({
  io: vi.fn((_origin: string, options: { auth: (callback: (value: { ticket: string }) => void) => void }) => {
    const socket = {
      io: { opts: { reconnection: true } },
      handlers: new Map<string, (value: unknown) => void>(),
      auth: options.auth,
      removeAllListeners: vi.fn(),
      off: vi.fn(),
      disconnect: vi.fn(),
      on: vi.fn((event: string, handler: (value: unknown) => void) => {
        socket.handlers.set(event, handler)
        return socket
      }),
    }
    mockState.sockets.push(socket)
    return socket
  }),
}))

vi.mock('../../lib/api', () => ({
  api: {
    http: { get: vi.fn() },
  },
}))

import { io } from 'socket.io-client'
import { api } from '../../lib/api'
import { NotificationRealtime } from './realtime'

describe('notification realtime', () => {
  beforeEach(() => {
    mockState.sockets.length = 0
    vi.clearAllMocks()
  })

  it('deduplicates eventId and id', async () => {
    vi.mocked(api.http.get).mockResolvedValue({ data: { success: true, data: { ticket: 'ticket-1', expiresAt: '2026-12-02T12:01:00Z' } } })
    const onNotification = vi.fn()
    const realtime = new NotificationRealtime({ baseUrl: 'http://localhost:3000/api', onNotification })
    await realtime.connect()
    const socket = mockState.sockets[0]
    socket.auth?.((value) => expect(value.ticket).toBe('ticket-1'))
    const notification = { id: 'n1', eventId: 'event-1', userId: 'u1', type: 'UTILITY_SUCCEEDED', message: 'ok', read: false, createdAt: '2026-12-02T12:00:00Z' }
    socket.handlers.get('notification:new')?.(notification)
    socket.handlers.get('notification:new')?.(notification)
    expect(onNotification).toHaveBeenCalledTimes(1)
  })

  it('disconnect removes listeners and later connect creates a new socket', async () => {
    vi.mocked(api.http.get).mockResolvedValue({ data: { success: true, data: { ticket: 'ticket-1', expiresAt: '2026-12-02T12:01:00Z' } } })
    const realtime = new NotificationRealtime({ baseUrl: 'http://localhost:3000/api', onNotification: vi.fn() })
    await realtime.connect()
    const first = mockState.sockets[0]
    realtime.disconnect()
    expect(first.removeAllListeners).toHaveBeenCalled()
    expect(first.disconnect).toHaveBeenCalled()
    await realtime.connect()
    expect(io).toHaveBeenCalledTimes(2)
  })

  it('does not create a second socket while one exists', async () => {
    vi.mocked(api.http.get).mockResolvedValue({ data: { success: true, data: { ticket: 'ticket-1', expiresAt: '2026-12-02T12:01:00Z' } } })
    const realtime = new NotificationRealtime({ baseUrl: 'http://localhost:3000/api', onNotification: vi.fn() })
    await realtime.connect()
    await realtime.connect()
    expect(io).toHaveBeenCalledTimes(1)
  })

  it('returns an empty ticket and reports ticket fetch failure', async () => {
    vi.mocked(api.http.get).mockRejectedValue(new Error('ticket failed'))
    const onError = vi.fn()
    const realtime = new NotificationRealtime({
      baseUrl: 'http://localhost:3000/api',
      onNotification: vi.fn(),
      onError,
    })
    await realtime.connect()
    const socket = mockState.sockets[0]
    const callback = vi.fn()
    socket.auth?.(callback)
    await Promise.resolve()
    expect(callback).toHaveBeenCalledWith({ ticket: '' })
    expect(onError).toHaveBeenCalled()
  })
})
