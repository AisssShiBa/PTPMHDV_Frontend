import type { MerchantQrDecodedShape, QrScanIntent } from './types'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const OUTLET_CODE_REGEX = /^[A-Za-z0-9_-]{3,64}$/
const SIGNED_TOKEN_REGEX = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

function decodeBase64UrlUtf8(input: string): string | null {
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/')
    const pad = normalized.length % 4
    if (pad === 1) return null
    const padded = pad === 0 ? normalized : normalized + '='.repeat(4 - pad)
    const out: number[] = []
    for (let i = 0; i < padded.length; i += 4) {
      const c1 = BASE64_ALPHABET.indexOf(padded[i])
      const c2 = BASE64_ALPHABET.indexOf(padded[i + 1])
      const c3 = padded[i + 2] === '=' ? -1 : BASE64_ALPHABET.indexOf(padded[i + 2])
      const c4 = padded[i + 3] === '=' ? -1 : BASE64_ALPHABET.indexOf(padded[i + 3])
      if (c1 < 0 || c2 < 0 || (padded[i + 2] !== '=' && c3 < 0) || (padded[i + 3] !== '=' && c4 < 0)) {
        return null
      }
      const n = (c1 << 18) | (c2 << 12) | ((c3 < 0 ? 0 : c3) << 6) | (c4 < 0 ? 0 : c4)
      out.push((n >> 16) & 0xff)
      if (c3 >= 0) out.push((n >> 8) & 0xff)
      if (c4 >= 0) out.push(n & 0xff)
    }
    return new TextDecoder().decode(new Uint8Array(out))
  } catch {
    return null
  }
}

function parseMerchantTokenShape(raw: string): MerchantQrDecodedShape | null {
  if (raw.length > 2048 || !SIGNED_TOKEN_REGEX.test(raw)) return null
  const separator = raw.lastIndexOf('.')
  if (separator <= 0) return null
  const decoded = decodeBase64UrlUtf8(raw.slice(0, separator))
  if (!decoded) return null
  const parts = decoded.split('|')
  if (parts.length !== 5) return null

  const [versionRaw, merchantId, outletId, outletCode, issuedAtRaw] = parts
  const issuedAt = Number(issuedAtRaw)
  if (Number(versionRaw) !== 1 || !Number.isInteger(issuedAt) || issuedAt <= 0) return null
  if (!UUID_REGEX.test(merchantId) || !UUID_REGEX.test(outletId)) return null
  if (!OUTLET_CODE_REGEX.test(outletCode)) return null

  return {
    version: 1,
    merchantId,
    outletId,
    outletCode,
    issuedAt
  }
}

/**
 * Classifies a scanned QR payload into MERCHANT_PAYMENT, QR_LOGIN, or INVALID.
 * Never holds or checks HMAC secrets locally; server verification is always required.
 */
export function parseScannedQrPayload(rawData: string | null | undefined): QrScanIntent {
  const trimmed = typeof rawData === 'string' ? rawData.trim() : ''
  if (trimmed.length === 0) {
    return { kind: 'INVALID', reason: 'Mã QR trống hoặc không đọc được nội dung.' }
  }

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>
      if (parsed && typeof parsed === 'object' && parsed.kind === 'TRAVEL_TICKET') {
        const bookingCode = typeof parsed.bookingCode === 'string' ? parsed.bookingCode.trim() : ''
        if (!bookingCode) {
          return { kind: 'INVALID', reason: 'Mã QR vé điện tử không hợp lệ.' }
        }
        return {
          kind: 'TRAVEL_TICKET',
          bookingCode,
          ...(typeof parsed.operator === 'string' && parsed.operator.trim() ? { operator: parsed.operator.trim() } : {}),
          ...(typeof parsed.route === 'string' && parsed.route.trim() ? { route: parsed.route.trim() } : {}),
          ...(typeof parsed.departDate === 'string' && parsed.departDate.trim() ? { departDate: parsed.departDate.trim() } : {}),
        }
      }
      if (parsed && typeof parsed === 'object' && parsed.kind === 'P2P_TRANSFER') {
        const recipient = typeof parsed.recipient === 'string' ? parsed.recipient.trim() : ''
        if (!recipient) {
          return { kind: 'INVALID', reason: 'Mã QR chuyển tiền không có thông tin người nhận.' }
        }
        return {
          kind: 'P2P_TRANSFER',
          recipient,
          ...(typeof parsed.fullName === 'string' && parsed.fullName.trim() ? { fullName: parsed.fullName.trim() } : {})
        }
      }
      if (parsed && typeof parsed === 'object' && parsed.kind === 'PAYMENT_APPROVAL') {
        const paymentId = typeof parsed.paymentId === 'string' ? parsed.paymentId.trim() : ''
        if (!UUID_REGEX.test(paymentId)) {
          return { kind: 'INVALID', reason: 'Mã QR thanh toán không có paymentId hợp lệ.' }
        }
        return {
          kind: 'PAYMENT_APPROVAL',
          paymentId,
          ...(typeof parsed.amount === 'string' && parsed.amount.trim() ? { amount: parsed.amount.trim() } : {}),
          ...(typeof parsed.title === 'string' && parsed.title.trim() ? { title: parsed.title.trim() } : {}),
        }
      }
      if (
        parsed &&
        typeof parsed === 'object' &&
        typeof parsed.qrId === 'string' &&
        parsed.qrId.trim().length > 0 &&
        typeof parsed.nonce === 'string' &&
        parsed.nonce.trim().length > 0
      ) {
        return {
          kind: 'QR_LOGIN',
          qrId: parsed.qrId.trim(),
          nonce: parsed.nonce.trim()
        }
      }
      return { kind: 'INVALID', reason: 'Mã QR đăng nhập không đủ thông tin hợp lệ.' }
    } catch {
      return { kind: 'INVALID', reason: 'Định dạng mã QR không hợp lệ.' }
    }
  }

  const merchantShape = parseMerchantTokenShape(trimmed)
  if (merchantShape) {
    return {
      kind: 'MERCHANT_PAYMENT',
      token: trimmed,
      shape: merchantShape
    }
  }

  return { kind: 'INVALID', reason: 'Mã QR không thuộc định dạng thanh toán hoặc đăng nhập FinVault.' }
}
