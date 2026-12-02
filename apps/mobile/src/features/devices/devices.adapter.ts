import axios from 'axios'
import { normalizeAxiosError, unwrap, type ApiResponse } from '@finvault/api-client'
import * as SecureStore from 'expo-secure-store'
import { api } from '../../lib/api'
import { parseDevices, notificationDeviceSchema, type NotificationDeviceDto } from './devices.schema'

const DEVICE_ID_KEY = 'finvault.notification.deviceId'

export async function getOrCreateDeviceId(): Promise<string> {
  const existing = await SecureStore.getItemAsync(DEVICE_ID_KEY)
  if (existing) return existing
  const next = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
  await SecureStore.setItemAsync(DEVICE_ID_KEY, next)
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

export async function registerDevice(deviceId: string): Promise<NotificationDeviceDto> {
  try {
    const response = await api.http.post<ApiResponse<unknown>>('/notifications/devices', { deviceId, platform: 'ANDROID' })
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
