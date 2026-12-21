export const PHONE_REGEX = /^0\d{9}$/
export const GMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@gmail\.com$/i

export type RegistrationPayload = {
  phone: string
  email: string
  username: string
  firstName: string
  lastName: string
  password: string
}

export type RegistrationValues = RegistrationPayload & { confirmPassword: string }
export type RegistrationErrors = Partial<Record<keyof RegistrationValues, string>>

export const emptyRegistrationValues: RegistrationValues = {
  phone: '',
  email: '',
  username: '',
  firstName: '',
  lastName: '',
  password: '',
  confirmPassword: '',
}

export function registrationPayload(values: RegistrationValues): RegistrationPayload {
  return {
    phone: values.phone.trim(),
    email: values.email.trim().toLowerCase(),
    username: values.username.trim(),
    firstName: values.firstName.trim(),
    lastName: values.lastName.trim(),
    password: values.password,
  }
}

export function passwordStrength(password: string): { score: 1 | 2 | 3 | 4; label: string } {
  let score = 0
  if (password.length >= 6) score++
  if (password.length >= 8) score++
  if (/[0-9]/.test(password)) score++
  if (/[A-Z]/.test(password) || /[^A-Za-z0-9]/.test(password)) score++
  if (score <= 1) return { score: 1, label: 'Yếu' }
  if (score === 2) return { score: 2, label: 'Trung bình' }
  if (score === 3) return { score: 3, label: 'Khá tốt' }
  return { score: 4, label: 'Rất mạnh' }
}

export function validateRegistration(values: RegistrationValues): RegistrationErrors {
  const payload = registrationPayload(values)
  const errors: RegistrationErrors = {}

  // This is an early format check; the backend remains the final validator.
  if (!payload.lastName) {
    errors.lastName = 'Vui lòng nhập họ và tên đệm'
  } else if (payload.lastName.length > 50) {
    errors.lastName = 'Họ tối đa 50 ký tự'
  }
  if (!payload.firstName) {
    errors.firstName = 'Vui lòng nhập tên'
  } else if (payload.firstName.length > 50) {
    errors.firstName = 'Tên tối đa 50 ký tự'
  }
  if (!payload.phone) {
    errors.phone = 'Vui lòng nhập số điện thoại'
  } else if (!PHONE_REGEX.test(payload.phone)) {
    errors.phone = 'Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng số 0'
  }
  if (!payload.email) {
    errors.email = 'Vui lòng nhập địa chỉ Gmail'
  } else if (!GMAIL_REGEX.test(payload.email)) {
    errors.email = 'Chỉ chấp nhận địa chỉ @gmail.com'
  }
  if (payload.username.length < 3) {
    errors.username = 'Tên đăng nhập phải có ít nhất 3 ký tự'
  } else if (payload.username.length > 50) {
    errors.username = 'Tên đăng nhập tối đa 50 ký tự'
  }
  if (payload.password.length < 6) {
    errors.password = 'Mật khẩu phải có ít nhất 6 ký tự'
  } else if (payload.password.length > 128) {
    errors.password = 'Mật khẩu tối đa 128 ký tự'
  }
  if (!values.confirmPassword) {
    errors.confirmPassword = 'Vui lòng nhập lại mật khẩu để xác nhận'
  } else if (values.confirmPassword !== payload.password) {
    errors.confirmPassword = 'Mật khẩu xác nhận không trùng khớp'
  }
  return errors
}
