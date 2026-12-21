import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  buildProfileUpdate,
  mapProfileIdentity,
  profileToFormValues,
  validateProfileValues
} from '../apps/mobile/src/features/profile/profile.schema'
import {
  MAX_KYC_FILE_SIZE,
  buildKycFormData,
  validateKycSubmission
} from '../apps/mobile/src/features/profile/kyc.validation'
import { pickKycImageSafe } from '../apps/mobile/src/features/profile/kycMediaPicker'
import { parseScannedQrPayload } from '../apps/mobile/src/features/qr/qrParser'
import { formatVnd, parseVndAmountString } from '../apps/mobile/src/features/qr/merchantQrPayment'
import {
  createTopupIntent,
  extractTopupCorrelation,
  isTopupTerminal,
  validateTopupAmount,
  validateTopupRedirectUrl
} from '../apps/mobile/src/features/funding/topup.schema'
import {
  buildCashOutPinVerifyPayload,
  createCashOutIntent,
  formatCashOutFailureReason,
  isCashOutInProgress,
  isCashOutTerminal,
  validateCashOutInput
} from '../apps/mobile/src/features/funding/cashout.schema'

test('T17: profile identity maps authUserId and profileId separately and preserves null vs empty string', () => {
  const profile = {
    id: '11111111-1111-4111-8111-111111111111',
    authUserId: '22222222-2222-4222-8222-222222222222',
    fullName: null,
    phone: null,
    address: '123 Le Loi'
  }

  assert.deepEqual(mapProfileIdentity(profile), {
    authUserId: '22222222-2222-4222-8222-222222222222',
    profileId: '11111111-1111-4111-8111-111111111111'
  })
  assert.deepEqual(profileToFormValues(profile), {
    fullName: '',
    phone: '',
    address: '123 Le Loi'
  })

  // Untouched null phone must NOT be emitted as "".
  const valid = validateProfileValues(profile, {
    fullName: '  Nguyen Huu  ',
    phone: '',
    address: '123 Le Loi'
  })
  assert.equal(valid.ok, true)
  if (valid.ok) {
    assert.deepEqual(valid.payload, { fullName: 'NGUYEN HUU' })
  }

  // Clearing an already-saved phone must be rejected instead of pretending empty string saved.
  const clearing = validateProfileValues({ ...profile, phone: '0912345678' }, {
    fullName: 'Nguyen Huu',
    phone: '   ',
    address: '123 Le Loi'
  })
  assert.equal(clearing.ok, false)
  if (!clearing.ok) {
    assert.ok(clearing.errors.phone)
  }

  // Attempting to inject kycTier or kycStatus from UI must be rejected.
  const tierInjection = validateProfileValues(profile, {
    fullName: 'Nguyen Huu',
    phone: '',
    address: '123 Le Loi',
    kycTier: 2
  })
  assert.equal(tierInjection.ok, false)
  assert.deepEqual(buildProfileUpdate(profile, { fullName: '', phone: '', address: '123 Le Loi' }), {})
})

test('T18: KYC validates JPEG/PNG <= 5 MiB, builds multipart FormData, and handles picker cancel/deny safely', async () => {
  const validFront = {
    uri: 'file:///tmp/front.jpg',
    mimeType: 'image/jpeg',
    fileName: 'front.jpg',
    fileSize: 1024,
    file: new Blob(['front-bytes'], { type: 'image/jpeg' })
  }
  const validBack = {
    uri: 'file:///tmp/back.png',
    mimeType: 'image/png',
    fileName: 'back.png',
    fileSize: 2048,
    file: new Blob(['back-bytes'], { type: 'image/png' })
  }

  const ok = validateKycSubmission({ idNumber: ' 079200001234 ', front: validFront, back: validBack })
  assert.equal(ok.ok, true)
  if (ok.ok) {
    assert.equal(ok.idNumber, '079200001234')
    const form = buildKycFormData({ idNumber: ok.idNumber, front: validFront, back: validBack })
    assert.equal(form.get('idNumber'), '079200001234')
    assert.ok(form.get('front'))
    assert.ok(form.get('back'))
  }

  // Reject WebP, > 5 MiB, 0-byte, and missing side.
  const invalidCases = [
    { idNumber: '123', front: { ...validFront, mimeType: 'image/webp', fileName: 'front.webp' }, back: validBack },
    { idNumber: '123', front: { ...validFront, fileSize: MAX_KYC_FILE_SIZE + 1 }, back: validBack },
    { idNumber: '123', front: { ...validFront, fileSize: 0 }, back: validBack },
    { idNumber: '123', front: validFront, back: null },
    { idNumber: '   ', front: validFront, back: validBack }
  ]
  for (const input of invalidCases) {
    assert.equal(validateKycSubmission(input).ok, false)
  }

  // Safe picker handles missing D07 adapter, permission denied, canceled, and thrown errors without crashing.
  const missing = await pickKycImageSafe(undefined, 'camera', 'front')
  assert.equal(missing.status, 'error')

  const denied = await pickKycImageSafe(
    {
      pickFromLibrary: async () => ({ status: 'denied', message: 'Denied' }),
      captureFromCamera: async () => ({ status: 'canceled' })
    },
    'library',
    'front'
  )
  assert.equal(denied.status, 'error')

  const canceled = await pickKycImageSafe(
    {
      pickFromLibrary: async () => ({ status: 'canceled' }),
      captureFromCamera: async () => ({ status: 'canceled' })
    },
    'camera',
    'back'
  )
  assert.equal(canceled.status, 'canceled')

  const thrown = await pickKycImageSafe(
    {
      pickFromLibrary: async () => { throw new Error('native crash') },
      captureFromCamera: async () => { throw new Error('native crash') }
    },
    'camera',
    'front'
  )
  assert.equal(thrown.status, 'error')
})

test('T19: mobile QR parser separates QR_LOGIN, MERCHANT_PAYMENT shape, and malformed payloads without HMAC secret', () => {
  const loginIntent = parseScannedQrPayload(JSON.stringify({ qrId: 'qr-123', nonce: 'nonce-456' }))
  assert.deepEqual(loginIntent, { kind: 'QR_LOGIN', qrId: 'qr-123', nonce: 'nonce-456' })

  const merchantId = '11111111-1111-4111-8111-111111111111'
  const outletId = '33333333-3333-4333-8333-333333333333'
  const body = Buffer.from(`1|${merchantId}|${outletId}|Q1-COUNTER|1700000000000`, 'utf8').toString('base64url')
  const merchantIntent = parseScannedQrPayload(`${body}.fake_server_sig`)
  assert.equal(merchantIntent.kind, 'MERCHANT_PAYMENT')
  if (merchantIntent.kind === 'MERCHANT_PAYMENT') {
    assert.equal(merchantIntent.shape.merchantId, merchantId)
    assert.equal(merchantIntent.shape.outletId, outletId)
    assert.equal(merchantIntent.shape.outletCode, 'Q1-COUNTER')
  }

  for (const invalid of ['', 'https://evil.example', '{"qrId":""}', 'abc', `${body}`, 'bad!token.sig']) {
    assert.equal(parseScannedQrPayload(invalid).kind, 'INVALID')
  }
})

test('T20: mobile QR payment amount validation uses BigInt VND strings and mobile code contains no secrets or logs', () => {
  assert.deepEqual(parseVndAmountString(' 0050000 '), { ok: true, amount: '50000' })
  assert.equal(formatVnd('50000'), '50.000 đ')
  for (const bad of ['0', '-100', '10.5', 'abc', '']) {
    assert.equal(parseVndAmountString(bad).ok, false)
  }

  const dirs = [
    join(process.cwd(), 'apps/mobile/src/features/profile'),
    join(process.cwd(), 'apps/mobile/src/features/qr'),
    join(process.cwd(), 'apps/mobile/src/features/funding')
  ]
  for (const dir of dirs) {
    for (const file of readdirSync(dir)) {
      const content = readFileSync(join(dir, file), 'utf8')
      assert.equal(/console\.(log|info|debug|warn|error)/.test(content), false, `${file} must not log`)
      assert.equal(/MERCHANT_QR_SECRET|VNP_HASH_SECRET|createHmac/.test(content), false, `${file} must not hold secrets`)
      assert.equal(/65\.000|65000/.test(content), false, `${file} must not contain sample amount 65.000`)
    }
  }
})

test('T21: mobile topup validates BigInt bounds, redirect allowlist, immutable Idempotency-Key, and ignores return success flags', () => {
  assert.deepEqual(validateTopupAmount('10000'), { ok: true, amount: '10000' })
  assert.deepEqual(validateTopupAmount('100000000'), { ok: true, amount: '100000000' })
  for (const invalid of ['9999', '100000001', '50000.5', '0', '-10000', 'abc']) {
    assert.equal(validateTopupAmount(invalid).ok, false)
  }

  const approved = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html'
  const validRedirect = validateTopupRedirectUrl(
    'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_TxnRef=NAP1234',
    approved
  )
  assert.equal(validRedirect.origin, 'https://sandbox.vnpayment.vn')

  for (const untrusted of [
    'http://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
    'https://evil.example/paymentv2/vpcpay.html',
    'https://sandbox.vnpayment.vn/other-path',
    'javascript:alert(1)'
  ]) {
    assert.throws(() => validateTopupRedirectUrl(untrusted, approved))
  }
  assert.throws(() => validateTopupRedirectUrl(approved, ''))

  const intent = createTopupIntent()
  const key1 = intent.acquire('100000')
  intent.release()
  const key2 = intent.acquire('100000')
  assert.equal(key1, key2)
  intent.release()
  assert.throws(() => intent.acquire('200000'))
  intent.reset()
  const key3 = intent.acquire('200000')
  assert.notEqual(key3, key1)
  intent.release()

  // Client-tampered return query containing vnp_ResponseCode=00 must never produce a credit flag;
  // only topupId (UUID) or vnp_TxnRef (NAP...) correlation is extracted for server GET lookup.
  const topupId = 'e5156448-bcea-4718-a045-6c748b4184d9'
  const corr = extractTopupCorrelation(
    `finvault://topup/return?topupId=${topupId}&vnp_TxnRef=NAP1234ABCD&vnp_ResponseCode=00&vnp_TransactionStatus=00`
  )
  assert.deepEqual(corr, { topupId, vnpTxnRef: 'NAP1234ABCD' })
  assert.equal(Object.keys(corr).includes('vnp_ResponseCode'), false)
  assert.deepEqual(extractTopupCorrelation('finvault://topup/return?topupId=not-a-uuid&vnp_TxnRef=BAD'), {})

  assert.equal(isTopupTerminal('PENDING'), false)
  assert.equal(isTopupTerminal('PROCESSING'), false)
  assert.equal(isTopupTerminal('APPROVED'), true)
  assert.equal(isTopupTerminal('FAILED'), true)
  assert.equal(isTopupTerminal('REJECTED'), true)
  assert.equal(isTopupTerminal('EXPIRED'), true)
})

test('T23: mobile cash-out validates optional destination, binds PIN to cashout.id, preserves Idempotency-Key, and keeps PAYOUT_PENDING non-terminal', () => {
  // Optional destination omitted when blank (no fake mandatory bank form).
  assert.deepEqual(validateCashOutInput({ amount: '50000', destination: '   ' }), {
    ok: true,
    payload: { amount: '50000' }
  })
  assert.deepEqual(validateCashOutInput({ amount: '50222', destination: '  MOCK-222  ' }), {
    ok: true,
    payload: { amount: '50222', destination: 'MOCK-222' }
  })
  for (const invalid of [
    { amount: '0' },
    { amount: '-50000' },
    { amount: '50000.5' },
    { amount: '1'.repeat(19) },
    { amount: '50000', destination: 'x'.repeat(256) }
  ]) {
    assert.equal(validateCashOutInput(invalid).ok, false)
  }

  // PIN verify payload must bind strictly to cashout.id (paymentId) and server amount.
  const pinPayload = buildCashOutPinVerifyPayload(
    { id: 'c0900000-0000-4000-8000-000000000001', amount: '50000.00' },
    ' 123456 '
  )
  assert.deepEqual(pinPayload, {
    pin: '123456',
    paymentId: 'c0900000-0000-4000-8000-000000000001',
    amount: '50000'
  })

  // Idempotency-Key preserved across retry of identical intent, rejected on changed payload.
  const intent = createCashOutIntent()
  const key1 = intent.acquire({ amount: '50000' })
  intent.release()
  const key2 = intent.acquire({ amount: '50000' })
  assert.equal(key1, key2)
  intent.release()
  assert.throws(() => intent.acquire({ amount: '60000' }))
  intent.reset()
  const key3 = intent.acquire({ amount: '60000' })
  assert.notEqual(key3, key1)
  intent.release()

  // State classification: PAYOUT_PENDING / HOLDING remain in-progress (never auto-released).
  assert.equal(isCashOutTerminal('REQUESTED'), false)
  assert.equal(isCashOutTerminal('HOLDING'), false)
  assert.equal(isCashOutTerminal('PAYOUT_PENDING'), false)
  assert.equal(isCashOutInProgress('HOLDING'), true)
  assert.equal(isCashOutInProgress('PAYOUT_PENDING'), true)
  assert.equal(isCashOutTerminal('SUCCEEDED'), true)
  assert.equal(isCashOutTerminal('FAILED'), true)

  assert.match(formatCashOutFailureReason('PAYOUT_FAILED'), /mô phỏng/i)
  assert.match(formatCashOutFailureReason('UNKNOWN_RAW_CODE'), /thất bại/i)
})
