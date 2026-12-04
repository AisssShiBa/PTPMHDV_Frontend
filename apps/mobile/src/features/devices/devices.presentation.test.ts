import { describe, expect, it, vi } from 'vitest'
import type { NotificationDeviceDto } from './devices.schema'
import {
  deviceErrorMessage,
  formatLastSeen,
  getDeviceRowPresentation,
  getDevicePlatform,
  getDeviceScreenState,
  getDeviceLabel,
  canRevokeDevice,
  revokeWithRollback,
  shortenDeviceId,
  splitDevices,
} from './devices.presentation'

const device = (id: string, deviceId: string, platform: NotificationDeviceDto['platform'] = 'ANDROID'): NotificationDeviceDto => ({
  id,
  deviceId,
  platform,
  createdAt: '2026-12-02T12:00:00Z',
  updatedAt: '2026-12-02T12:00:00Z',
})

describe('device presentation', () => {
  it('marks only the exact SecureStore device ID as current and removes other details from display helpers', () => {
    const current = device('00000000-0000-4000-8000-000000000001', 'current-device-1234')
    const other = device('00000000-0000-4000-8000-000000000002', 'other-device-5678', 'IOS')
    const groups = splitDevices([current, other], 'current-device-1234')

    expect(groups.current?.id).toBe(current.id)
    expect(groups.others.map((item) => item.id)).toEqual([other.id])
    expect(getDeviceLabel('IOS')).toBe('iPhone')
    expect(getDevicePlatform('android')).toBe('ANDROID')
    expect(getDevicePlatform('ios')).toBe('IOS')
    expect(getDevicePlatform('web')).toBe('WEB')
    expect(shortenDeviceId(current.deviceId)).toBe('curr…1234')
    expect(shortenDeviceId('short')).not.toContain('short')
    expect(canRevokeDevice(true)).toBe(false)
    expect(canRevokeDevice(false)).toBe(true)
  })

  it('exposes only masked device details and activity text in the row presentation', () => {
    const row = {
      ...device('00000000-0000-4000-8000-000000000003', 'device-secret-9876', 'ANDROID'),
      pushToken: 'push-token-secret',
    }

    const presentation = getDeviceRowPresentation(row, false, Date.parse('2026-12-02T12:00:00Z'))

    expect(presentation).toEqual({
      platformLabel: 'Android',
      deviceIdLabel: 'devi…9876',
      lastSeenLabel: 'Chưa ghi nhận hoạt động',
      isCurrent: false,
    })
    expect(JSON.stringify(presentation)).not.toContain('push-token-secret')
    expect(JSON.stringify(presentation)).not.toContain('device-secret-9876')
  })

  it('distinguishes loading, error, empty, and populated list states', () => {
    expect(getDeviceScreenState({ loading: true, hasDevices: false, error: '' })).toBe('loading')
    expect(getDeviceScreenState({ loading: false, hasDevices: false, error: 'failed' })).toBe('error')
    expect(getDeviceScreenState({ loading: false, hasDevices: false, error: '' })).toBe('empty')
    expect(getDeviceScreenState({ loading: false, hasDevices: true, error: '' })).toBe('list')
  })

  it('formats recent activity in Vietnamese time and handles missing timestamps', () => {
    const now = Date.parse('2026-12-02T05:00:00Z')
    expect(formatLastSeen('2026-12-02T04:59:30Z', now)).toBe('Vừa xong')
    expect(formatLastSeen('2026-12-02T04:50:00Z', now)).toBe('10 phút trước')
    expect(formatLastSeen('2026-12-01T04:50:00Z', now)).toContain('Hôm qua')
    expect(formatLastSeen(null, now)).toBe('Chưa ghi nhận hoạt động')
  })

  it('calls revoke with the API row ID and restores the original list when it fails', async () => {
    const items = [device('row-1', 'device-1'), device('row-2', 'device-2')]
    const updates: NotificationDeviceDto[][] = []
    const revoke = vi.fn(async (id: string) => {
      if (id === 'row-2') throw { status: 403 }
    })

    const success = await revokeWithRollback(items, 'row-1', revoke, (next) => updates.push(next))
    const failure = await revokeWithRollback(success.devices, 'row-2', revoke, (next) => updates.push(next))

    expect(revoke).toHaveBeenNthCalledWith(1, 'row-1')
    expect(success.devices.map((item) => item.id)).toEqual(['row-2'])
    expect(failure.devices).toEqual(success.devices)
    expect(updates[0].map((item) => item.id)).toEqual(['row-2'])
    expect(updates.at(-1)).toEqual(success.devices)
    expect(deviceErrorMessage(failure.error)).toBe('Bạn không có quyền thu hồi thiết bị này.')
    expect(deviceErrorMessage({ status: 404 })).toContain('không còn trong danh sách')
  })

  it('shows an explicit message when automatic registration hits the device limit', () => {
    expect(deviceErrorMessage({ code: 'DEVICE_LIMIT_REACHED' })).toContain('giới hạn 10 thiết bị')
  })
})
