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

export function validateRegistration(values: RegistrationValues): RegistrationErrors {
  const payload = registrationPayload(values)
  const errors: RegistrationErrors = {}

  // This is an early format check; the backend remains the final validator.
  if (!PHONE_REGEX.test(payload.phone)) {
    errors.phone = 'Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng số 0.'
  }
  if (!GMAIL_REGEX.test(payload.email)) {
    errors.email = 'Vui lòng nhập địa chỉ Gmail hợp lệ (@gmail.com).'
  }
  if (payload.username.length < 3 || payload.username.length > 50) {
    errors.username = 'Tên đăng nhập phải có từ 3 đến 50 ký tự.'
  }
  if (!payload.lastName || payload.lastName.length > 50) {
    errors.lastName = 'Nhập họ và tên đệm, tối đa 50 ký tự.'
  }
  if (!payload.firstName || payload.firstName.length > 50) {
    errors.firstName = 'Nhập tên, tối đa 50 ký tự.'
  }
  if (payload.password.length < 6 || payload.password.length > 128) {
    errors.password = 'Mật khẩu phải có từ 6 đến 128 ký tự.'
  }
  if (!values.confirmPassword) {
    errors.confirmPassword = 'Nhập lại mật khẩu.'
  } else if (values.confirmPassword !== payload.password) {
    errors.confirmPassword = 'Mật khẩu nhập lại không khớp.'
  }
  return errors
}
