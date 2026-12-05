import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
}))
import { createV4DeviceId, getOrCreateDeviceId, DeviceIdStorageError } from './devices.adapter'

describe('device ID', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('uses the same stored ID', async () => {
    const storage = {
      getItemAsync: vi.fn(async () => 'phone.main'),
      setItemAsync: vi.fn(async () => undefined),
    }
    const first = await getOrCreateDeviceId(storage)
    const second = await getOrCreateDeviceId(storage)
    expect(first).toBe('phone.main')
    expect(second).toBe('phone.main')
    expect(storage.setItemAsync).not.toHaveBeenCalled()
  })

  it('creates a valid UUID when storage is empty', async () => {
    const storage = {
      getItemAsync: vi.fn(async () => null),
      setItemAsync: vi.fn(async () => undefined),
    }
    const id = await getOrCreateDeviceId(storage)
    expect(id).toMatch(/^[A-Za-z0-9._:-]+$/)
    expect(id.length).toBeLessThanOrEqual(128)
  })

  it('fails deterministically on SecureStore read error', async () => {
    const storage = {
      getItemAsync: vi.fn(async () => { throw new Error('secure-store unavailable') }),
      setItemAsync: vi.fn(async () => undefined),
    }
    await expect(getOrCreateDeviceId(storage)).rejects.toBeInstanceOf(DeviceIdStorageError)
  })

  it('creates a UUID v4 shape', () => {
    expect(createV4DeviceId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })

  it('creates and stores an ID using Expo when Web Crypto is unavailable', async () => {
    const id = '12345678-1234-4234-8234-123456789abc'
    vi.stubGlobal('crypto', undefined)
    vi.stubGlobal('expo', { uuidv4: vi.fn(() => id) })
    const storage = {
      getItemAsync: vi.fn(async () => null),
      setItemAsync: vi.fn(async () => undefined),
    }

    await expect(getOrCreateDeviceId(storage)).resolves.toBe(id)
    expect(storage.setItemAsync).toHaveBeenCalledWith('finvault.notification.deviceId', id)
  })
})
