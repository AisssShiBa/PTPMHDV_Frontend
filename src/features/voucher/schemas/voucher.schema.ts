import { z } from 'zod'
import { VOUCHER_PAYMENT_TYPES, type VoucherPaymentType } from '../types/voucher.types'

const positiveVndPattern = /^[1-9]\d{0,17}$/
const nonNegativeVndPattern = /^(?:0|[1-9]\d{0,17})$/
const percentPattern = /^(\d{1,3})(?:\.(\d{1,2}))?$/
const positiveIntPattern = /^[1-9]\d{0,8}$/

const paymentTypeEnum = z.enum(VOUCHER_PAYMENT_TYPES as unknown as [VoucherPaymentType, ...VoucherPaymentType[]])

export const createAdminVoucherSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2, 'Mã voucher phải có ít nhất 2 ký tự.')
      .max(50, 'Mã voucher tối đa 50 ký tự.')
      .regex(/^[A-Za-z0-9_-]+$/, 'Mã voucher chỉ được gồm chữ cái, số, dấu "_" hoặc "-".'),
    title: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập tiêu đề chiến dịch.')
      .max(255, 'Tiêu đề tối đa 255 ký tự.'),
    discountType: z.enum(['FIXED', 'PERCENT']),
    discountValue: z.string().trim().min(1, 'Vui lòng nhập giá trị giảm.'),
    maxDiscountAmount: z.string().trim().optional(),
    minOrderAmount: z.string().trim().optional(),
    applicableTypes: z.array(paymentTypeEnum).default([]),
    totalQuota: z
      .string()
      .trim()
      .regex(positiveIntPattern, 'Tổng lượt phát hành phải là số nguyên lớn hơn 0.'),
    perUserLimit: z
      .string()
      .trim()
      .regex(positiveIntPattern, 'Giới hạn mỗi người dùng phải là số nguyên lớn hơn 0.'),
    startAt: z.string().trim().min(1, 'Vui lòng chọn thời gian bắt đầu.'),
    endAt: z.string().trim().min(1, 'Vui lòng chọn thời gian kết thúc.')
  })
  .superRefine((data, ctx) => {
    if (data.discountType === 'FIXED') {
      if (!positiveVndPattern.test(data.discountValue)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['discountValue'],
          message: 'Số tiền giảm cố định phải là số nguyên dương VND.'
        })
      }
    } else {
      const match = percentPattern.exec(data.discountValue)
      if (!match) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['discountValue'],
          message: 'Phần trăm giảm phải là số hợp lệ (tối đa 2 chữ số thập phân).'
        })
      } else {
        const basisPoints = BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'))
        if (basisPoints <= 0n || basisPoints > 10000n) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['discountValue'],
            message: 'Phần trăm giảm phải lớn hơn 0 và không vượt quá 100.'
          })
        }
      }
    }

    if (data.maxDiscountAmount && data.maxDiscountAmount.length > 0) {
      if (!positiveVndPattern.test(data.maxDiscountAmount)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['maxDiscountAmount'],
          message: 'Mức giảm tối đa phải là số nguyên dương VND.'
        })
      }
    }

    if (data.minOrderAmount && data.minOrderAmount.length > 0) {
      if (!nonNegativeVndPattern.test(data.minOrderAmount)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['minOrderAmount'],
          message: 'Giá trị đơn tối thiểu phải là số nguyên không âm VND.'
        })
      }
    }

    const startMs = Date.parse(data.startAt)
    const endMs = Date.parse(data.endAt)
    if (Number.isNaN(startMs)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['startAt'],
        message: 'Thời gian bắt đầu không hợp lệ.'
      })
    }
    if (Number.isNaN(endMs)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endAt'],
        message: 'Thời gian kết thúc không hợp lệ.'
      })
    }
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs <= startMs) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endAt'],
        message: 'Thời gian kết thúc phải lớn hơn thời gian bắt đầu.'
      })
    }
  })

export type CreateAdminVoucherFormValues = z.input<typeof createAdminVoucherSchema>
