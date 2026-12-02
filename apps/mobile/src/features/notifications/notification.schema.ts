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

const notificationSchema = z.object({
  id: z.string().min(1),
  eventId: z.string().min(1).nullable().optional(),
  userId: z.string().min(1),
  type: z.string().min(1),
  message: z.string(),
  read: z.boolean(),
  createdAt: z.string().datetime(),
})

export const notificationPageSchema = z.object({
  notifications: z.array(notificationSchema),
  unreadCount: z.number().int().nonnegative(),
  pagination: z.object({
    page: z.number().int().positive(),
    limit: z.number().int().positive(),
    total: z.number().int().nonnegative(),
    totalPages: z.number().int().nonnegative(),
  }),
})

export type NotificationDto = z.infer<typeof notificationSchema>
export type NotificationPageDto = z.infer<typeof notificationPageSchema>

export function parseNotificationPage(raw: unknown): NotificationPageDto {
  const parsed = notificationPageSchema.safeParse(raw)
  if (!parsed.success) {
    throw new ContractError('INVALID_NOTIFICATION_RESPONSE', 'Phản hồi thông báo không đúng hợp đồng.')
  }
  return parsed.data
}
