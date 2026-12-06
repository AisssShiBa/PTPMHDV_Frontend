import axios from 'axios'
import { normalizeAxiosError, unwrap, type ApiResponse } from '@finvault/api-client'
import * as SecureStore from 'expo-secure-store'
import { api } from '../../lib/api'
import { tryCreateSecureUuid } from '../../lib/secureUuid'
import { parseDevices, notificationDeviceSchema, type NotificationDeviceDto } from './devices.schema'

const DEVICE_ID_KEY = 'finvault.notification.deviceId'

export class DeviceIdStorageError extends Error {
  constructor(message = 'Không thể truy cập mã định danh thiết bị an toàn.') {
    super(message)
    this.name = 'DeviceIdStorageError'
  }
}

export class DeviceIdGenerationError extends Error {
  constructor(message = 'Thiết bị không cung cấp nguồn tạo UUID an toàn.') {
    super(message)
    this.name = 'DeviceIdGenerationError'
  }
}

export function createV4DeviceId(): string {
  const uuid = tryCreateSecureUuid()
  if (uuid) return uuid
  const cryptoApi = globalThis.crypto
  if (typeof cryptoApi?.getRandomValues === 'function') {
    const bytes = new Uint8Array(16)
    cryptoApi.getRandomValues(bytes)
    bytes[6] = (bytes[6] & 0x0f) | 0x40
    bytes[8] = (bytes[8] & 0x3f) | 0x80
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0'))
    return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10).join('')}`
  }
  throw new DeviceIdGenerationError()
}

export interface DeviceIdStorage {
  getItemAsync(key: string): Promise<string | null>
  setItemAsync(key: string, value: string): Promise<void>
}

export async function getOrCreateDeviceId(
  storage: DeviceIdStorage = SecureStore,
): Promise<string> {
  let existing: string | null
  try {
    existing = await storage.getItemAsync(DEVICE_ID_KEY)
  } catch {
    throw new DeviceIdStorageError()
  }
  if (existing) {
    if (!/^[A-Za-z0-9._:-]+$/.test(existing) || existing.length > 128) {
      throw new DeviceIdStorageError('Mã định danh thiết bị lưu trữ không hợp lệ.')
    }
    return existing
  }
  const next = createV4DeviceId()
  if (!/^[A-Za-z0-9._:-]+$/.test(next) || next.length > 128) {
    throw new DeviceIdGenerationError()
  }
  try {
    await storage.setItemAsync(DEVICE_ID_KEY, next)
  } catch {
    throw new DeviceIdStorageError()
  }
  return next
}

export async function listDevices(): Promise<NotificationDeviceDto[]> {
  try {
    const response = await api.http.get<ApiResponse<unknown>>('/notifications/devices')
    return parseDevices(unwrap(response.data))
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}

export async function registerDevice(
  deviceId: string,
  platform: NotificationDeviceDto['platform'] = 'ANDROID',
): Promise<NotificationDeviceDto> {
  try {
    const response = await api.http.post<ApiResponse<unknown>>('/notifications/devices', { deviceId, platform })
    const device = unwrap(response.data)
    const parsed = notificationDeviceSchema.safeParse(device)
    if (!parsed.success) throw new Error('INVALID_DEVICE_RESPONSE')
    return parsed.data
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}

export async function revokeDevice(id: string): Promise<NotificationDeviceDto> {
  try {
    const response = await api.http.delete<ApiResponse<unknown>>(`/notifications/devices/${encodeURIComponent(id)}`)
    const device = unwrap(response.data)
    const parsed = notificationDeviceSchema.safeParse(device)
    if (!parsed.success) throw new Error('INVALID_DEVICE_RESPONSE')
    return parsed.data
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) throw normalizeAxiosError(error)
    throw error
  }
}
