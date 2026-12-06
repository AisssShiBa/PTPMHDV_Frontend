import { describe, expect, it } from 'vitest'
import { parseDevices } from './devices.schema'

describe('device contract', () => {
  it('parses a valid Android device', () => {
    const devices = parseDevices({
      devices: [{
        id: '00000000-0000-4000-8000-000000000001',
        deviceId: 'phone.main',
        platform: 'ANDROID',
        createdAt: '2026-12-02T12:00:00Z',
        hasPushToken: false,
      }],
    })
    expect(devices[0].platform).toBe('ANDROID')
    expect(devices[0].hasPushToken).toBe(false)
  })

  it('rejects an invalid deviceId', () => {
    expect(() => parseDevices({
      devices: [{
        id: '00000000-0000-4000-8000-000000000001',
        deviceId: 'bad device!',
        platform: 'ANDROID',
        createdAt: '2026-12-02T12:00:00Z',
        hasPushToken: false,
      }],
    })).toThrow()
  })
})
