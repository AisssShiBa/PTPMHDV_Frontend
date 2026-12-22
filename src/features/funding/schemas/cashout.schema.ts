import { z } from 'zod'
import { moneySchema, responseMoneySchema } from './topup.schema'
import { isValidMoneyInput, parseVndToBigInt } from '@/lib/format'
export const cashoutInputSchema = z
  .object({
    amount: moneySchema.refine(
      (value) => isValidMoneyInput(value) && parseVndToBigInt(value) >= 10000n,
      'Số tiền rút tối thiểu là 10.000 VND.',
    ),
    destination: z.string().trim().max(255).optional(),
    bankBin: z
      .string()
      .trim()
      .refine((v) => v === '' || /^\d{6}$/.test(v), 'Mã ngân hàng không hợp lệ.')
      .optional(),
    accountNumber: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || /^[A-Za-z0-9]{4,30}$/.test(v),
        'Số tài khoản gồm 4 đến 30 ký tự chữ hoặc số.',
      )
      .optional(),
  })
  .refine(
    (data) => Boolean(data.bankBin) === Boolean(data.accountNumber),
    {
      message: 'Vui lòng chọn ngân hàng và nhập đầy đủ số tài khoản nhận.',
      path: ['accountNumber'],
    },
  )
export const cashoutStatusSchema = z.enum([
  'REQUESTED',
  'HOLDING',
  'PAYOUT_PENDING',
  'SUCCEEDED',
  'FAILED',
])
export const cashoutSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  amount: responseMoneySchema,
  destination: z.string().nullable(),
  status: cashoutStatusSchema,
  failureReason: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  replayed: z.boolean().optional(),
})
