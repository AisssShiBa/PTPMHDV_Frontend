import { describe, expect, it } from 'vitest'
import { loginSchema, registerSchema, toRegisterDto } from '@/features/auth/schemas/auth.schema'
import { registrationPayload, validateRegistration } from '../../apps/mobile/src/features/auth/registration'

describe('Web auth schemas', () => {
  it('accepts valid registration with phone, @gmail.com, username, names, and matching password', () => {
    const parsed = registerSchema.parse({
      lastName: 'Nguyễn Văn',
      firstName: 'An',
      phone: '0912345678',
      email: 'An.Nguyen@Gmail.com',
      emailCode: 'a7k9m2',
      username: 'annguyen',
      password: 'Password123',
      confirmPassword: 'Password123',
      terms: true
    })

    expect(toRegisterDto(parsed)).toEqual({
      phone: '0912345678',
      email: 'an.nguyen@gmail.com',
      emailCode: 'A7K9M2',
      username: 'annguyen',
      firstName: 'An',
      lastName: 'Nguyễn Văn',
      password: 'Password123'
    })
  })

  it('rejects non-gmail email addresses and invalid phone numbers', () => {
    const result = registerSchema.safeParse({
      lastName: 'Nguyễn',
      firstName: 'An',
      phone: '12345',
      email: 'an@yahoo.com',
      username: 'annguyen',
      password: 'Password123',
      confirmPassword: 'Password123',
      terms: true
    })

    expect(result.success).toBe(false)
    if (!result.success) {
      const fields = result.error.issues.map(issue => issue.path[0])
      expect(fields).toContain('phone')
      expect(fields).toContain('email')
    }
  })

  it('accepts login with phone or username', () => {
    expect(loginSchema.safeParse({ username: '0912345678', password: 'secret' }).success).toBe(true)
    expect(loginSchema.safeParse({ username: 'annguyen', password: 'secret' }).success).toBe(true)
  })
})

describe('Mobile registration validation', () => {
  it('validates phone and @gmail.com and normalizes payload', () => {
    const valid = {
      lastName: 'Trần',
      firstName: 'Bình',
      phone: ' 0987654321 ',
      email: ' Binh.Tran@GMAIL.com ',
      username: 'binhtran',
      password: 'Password123',
      confirmPassword: 'Password123'
    }

    expect(validateRegistration(valid)).toEqual({})
    expect(registrationPayload(valid)).toEqual({
      lastName: 'Trần',
      firstName: 'Bình',
      phone: '0987654321',
      email: 'binh.tran@gmail.com',
      username: 'binhtran',
      password: 'Password123'
    })
  })

  it('rejects invalid phone and non-gmail email on mobile', () => {
    const errors = validateRegistration({
      lastName: 'Trần',
      firstName: 'Bình',
      phone: '09876',
      email: 'binh@demo.vn',
      username: 'binhtran',
      password: 'Password123',
      confirmPassword: 'Password123'
    })

    expect(errors.phone).toBeTruthy()
    expect(errors.email).toBeTruthy()
  })
})
