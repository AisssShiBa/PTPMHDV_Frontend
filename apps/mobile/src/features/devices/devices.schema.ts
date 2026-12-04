import { z } from 'zod'

export class ContractError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly field?: string
  ) {
    super(message)
    this.name = 'ContractError'
  }
}

export const notificationDeviceSchema = z.object({
  id: z.string().uuid(),
  deviceId: z.string().regex(/^[A-Za-z0-9._:-]+$/).max(128),
  platform: z.enum(['ANDROID', 'IOS', 'WEB']),
  pushToken: z.string().nullable().optional(),
  revokedAt: z.string().datetime().nullable().optional(),
  lastSeenAt: z.string().datetime().nullable().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
})

export type NotificationDeviceDto = z.infer<typeof notificationDeviceSchema>

export function parseDevices(raw: unknown): NotificationDeviceDto[] {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { devices?: unknown }).devices)) {
    throw new ContractError('INVALID_DEVICES_RESPONSE', 'Phản hồi thiết bị không hợp lệ.')
  }
  const result = z.array(notificationDeviceSchema).safeParse((raw as { devices: unknown[] }).devices)
  if (!result.success) throw new ContractError('INVALID_DEVICE', 'Thiết bị không đúng hợp đồng.')
  return result.data
}
