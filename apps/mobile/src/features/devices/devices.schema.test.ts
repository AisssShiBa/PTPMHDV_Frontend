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
        updatedAt: '2026-12-02T12:00:00Z',
      }],
    })
    expect(devices[0].platform).toBe('ANDROID')
  })

  it('rejects an invalid deviceId', () => {
    expect(() => parseDevices({
      devices: [{
        id: '00000000-0000-4000-8000-000000000001',
        deviceId: 'bad device!',
        platform: 'ANDROID',
        createdAt: '2026-12-02T12:00:00Z',
        updatedAt: '2026-12-02T12:00:00Z',
      }],
    })).toThrow()
  })
})
