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

const vndString = z.union([z.string().regex(/^\d+(?:\.00)?$/), z.number().int().nonnegative().transform(String)])

export const utilityOrderSchema = z.object({
  orderId: z.string().uuid(),
  type: z.enum(['TELCO_TOPUP', 'BILL_PAY']),
  status: z.enum(['PENDING_PAYMENT', 'PAID', 'PROVIDER_PENDING', 'SUCCESS', 'FAILED', 'REFUND_REQUESTED', 'REFUNDED', 'REFUND_FAILED']),
  amount: vndString,
  discountAmount: vndString,
  target: z.string().min(1),
  providerCode: z.string().nullable().optional(),
  providerRef: z.string().nullable().optional(),
  paymentId: z.string().uuid().nullable().optional(),
  failureReason: z.string().nullable().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
})

export const billLookupSchema = z.object({
  provider: z.string().min(1),
  customerCode: z.string().min(1),
  customerName: z.string(),
  amount: z.string().regex(/^\d+$/),
  period: z.string(),
  amountFormatted: z.string(),
})

export type UtilityOrderDto = z.infer<typeof utilityOrderSchema>
export type BillLookupDto = z.infer<typeof billLookupSchema>

export function parseUtilityOrder(raw: unknown): UtilityOrderDto {
  const parsed = utilityOrderSchema.safeParse(raw)
  if (!parsed.success) throw new ContractError('INVALID_UTILITY_ORDER', 'Phản hồi đơn tiện ích không đúng hợp đồng.')
  return parsed.data
}

export function parseBillLookup(raw: unknown): BillLookupDto {
  const parsed = billLookupSchema.safeParse(raw)
  if (!parsed.success) throw new ContractError('INVALID_BILL_LOOKUP', 'Phản hồi tra cứu hóa đơn không hợp lệ.')
  return parsed.data
}
