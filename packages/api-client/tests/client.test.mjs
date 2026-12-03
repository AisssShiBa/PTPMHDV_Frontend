import assert from 'node:assert/strict'
import { once } from 'node:events'
import http from 'node:http'
import test from 'node:test'
import { ApiError, createApiClient, unwrap } from '../src/index.ts'

async function listen(handler) {
  const server = http.createServer(handler)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return {
    server,
    baseURL: `http://127.0.0.1:${server.address().port}/api`,
    close: () => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
  }
}

function json(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json', 'x-request-id': 'request-test' })
  response.end(JSON.stringify(body))
}

function store(initial = {}) {
  let session = {
    accessToken: initial.accessToken ?? 'old-token',
    refreshToken: initial.refreshToken ?? 'refresh-token',
    user: { id: initial.userId ?? 'user-a' }
  }
  let clearCount = 0
  return {
    getAccessToken: () => session.accessToken,
    getRefreshToken: () => session.refreshToken,
    getUserId: () => session.user?.id,
    setSession: value => { session = value },
    clear: () => { clearCount += 1; session = {} },
    replace: value => { session = value },
    get clearCount() { return clearCount }
  }
}

test('attaches Bearer, refreshes once after 401, and replays the request', async t => {
  let protectedCalls = 0
  let refreshCalls = 0
  const server = await listen((request, response) => {
    if (request.url === '/api/auth/refresh') {
      refreshCalls += 1
      return json(response, 200, { success: true, data: { accessToken: 'new-token', user: { id: 'user-a' } } })
    }
    protectedCalls += 1
    if (request.headers.authorization === 'Bearer old-token') {
      return json(response, 401, { success: false, error: { code: 'EXPIRED', message: 'expired' } })
    }
    return json(response, 200, { success: true, data: { ok: true } })
  })
  t.after(server.close)
  const tokenStore = store()
  const api = createApiClient({ baseURL: server.baseURL, platform: 'web', tokenStore })

  assert.deepEqual((await api.http.get('/protected')).data, { success: true, data: { ok: true } })
  assert.equal(protectedCalls, 2)
  assert.equal(refreshCalls, 1)
})

test('20 concurrent 401 responses share exactly one refresh request', async t => {
  let refreshCalls = 0
  const server = await listen((request, response) => {
    if (request.url === '/api/auth/refresh') {
      refreshCalls += 1
      setTimeout(() => json(response, 200, {
        success: true,
        data: { accessToken: 'new-token', user: { id: 'user-a' } }
      }), 30)
      return
    }
    if (request.headers.authorization === 'Bearer old-token') {
      return json(response, 401, { success: false, error: { code: 'EXPIRED', message: 'expired' } })
    }
    return json(response, 200, { success: true, data: { ok: true } })
  })
  t.after(server.close)
  const api = createApiClient({ baseURL: server.baseURL, platform: 'web', tokenStore: store() })

  const responses = await Promise.all(
    Array.from({ length: 20 }, (_, index) => api.http.get(`/protected/${index}`))
  )
  assert.equal(responses.length, 20)
  assert.equal(refreshCalls, 1)
})

test('failed refresh clears the session and notifies the app', async t => {
  let expiredCalls = 0
  const server = await listen((request, response) => {
    json(response, 401, { success: false, error: { code: 'REFRESH_REJECTED', message: 'expired' } })
  })
  t.after(server.close)
  const tokenStore = store()
  const api = createApiClient({
    baseURL: server.baseURL,
    platform: 'web',
    tokenStore,
    onSessionExpired: () => { expiredCalls += 1 }
  })

  await assert.rejects(api.http.get('/protected'), error => {
    assert.ok(error instanceof ApiError)
    assert.equal(error.status, 401)
    assert.equal(error.code, 'REFRESH_REJECTED')
    assert.equal(error.requestId, 'request-test')
    return true
  })
  assert.equal(tokenStore.clearCount, 1)
  assert.equal(expiredCalls, 1)
})

test('refresh network failure preserves the session and does not notify expiration', async t => {
  const server = await listen(request => request.socket.destroy())
  t.after(server.close)
  const tokenStore = store()
  let expiredCalls = 0
  const api = createApiClient({
    baseURL: server.baseURL,
    platform: 'mobile',
    tokenStore,
    onSessionExpired: () => { expiredCalls += 1 }
  })

  await assert.rejects(api.auth.refresh(), error => {
    assert.ok(error instanceof ApiError)
    assert.equal(error.code, 'NETWORK_ERROR')
    return true
  })
  assert.equal(tokenStore.clearCount, 0)
  assert.equal(expiredCalls, 0)
  assert.equal(tokenStore.getRefreshToken(), 'refresh-token')
})

test('refresh server error preserves the session', async t => {
  const server = await listen((request, response) => {
    json(response, 500, { success: false, error: { code: 'INTERNAL_ERROR', message: 'unavailable' } })
  })
  t.after(server.close)
  const tokenStore = store()
  let expiredCalls = 0
  const api = createApiClient({
    baseURL: server.baseURL,
    platform: 'mobile',
    tokenStore,
    onSessionExpired: () => { expiredCalls += 1 }
  })

  await assert.rejects(api.auth.refresh(), error => {
    assert.ok(error instanceof ApiError)
    assert.equal(error.status, 500)
    assert.equal(error.code, 'INTERNAL_ERROR')
    return true
  })
  assert.equal(tokenStore.clearCount, 0)
  assert.equal(expiredCalls, 0)
  assert.equal(tokenStore.getRefreshToken(), 'refresh-token')
})

test('refresh rejection with 401 clears the session and notifies expiration', async t => {
  const server = await listen((request, response) => {
    json(response, 401, { success: false, error: { code: 'REFRESH_REJECTED', message: 'expired' } })
  })
  t.after(server.close)
  const tokenStore = store()
  let expiredCalls = 0
  const api = createApiClient({
    baseURL: server.baseURL,
    platform: 'mobile',
    tokenStore,
    onSessionExpired: () => { expiredCalls += 1 }
  })

  await assert.rejects(api.auth.refresh(), error => {
    assert.ok(error instanceof ApiError)
    assert.equal(error.code, 'SESSION_EXPIRED')
    return true
  })
  assert.equal(tokenStore.clearCount, 1)
  assert.equal(expiredCalls, 1)
})

test('successful refresh response without session credentials expires the session', async t => {
  const server = await listen((request, response) => {
    json(response, 200, { success: true, data: { accessToken: 'new-token', user: {} } })
  })
  t.after(server.close)
  const tokenStore = store()
  let expiredCalls = 0
  const api = createApiClient({
    baseURL: server.baseURL,
    platform: 'mobile',
    tokenStore,
    onSessionExpired: () => { expiredCalls += 1 }
  })

  await assert.rejects(api.auth.refresh(), error => {
    assert.ok(error instanceof ApiError)
    assert.equal(error.code, 'SESSION_EXPIRED')
    return true
  })
  assert.equal(tokenStore.clearCount, 1)
  assert.equal(expiredCalls, 1)
})

test('does not replay an old account request using a new account session', async t => {
  let refreshStarted
  const refreshReady = new Promise(resolve => { refreshStarted = resolve })
  let releaseRefresh
  const refreshGate = new Promise(resolve => { releaseRefresh = resolve })
  let protectedCalls = 0
  const server = await listen(async (request, response) => {
    if (request.url === '/api/auth/refresh') {
      refreshStarted()
      await refreshGate
      return json(response, 200, { success: true, data: { accessToken: 'new-a', user: { id: 'user-a' } } })
    }
    protectedCalls += 1
    return json(response, 401, { success: false, error: { code: 'EXPIRED', message: 'expired' } })
  })
  t.after(server.close)
  const tokenStore = store()
  const api = createApiClient({ baseURL: server.baseURL, platform: 'web', tokenStore })
  const oldRequest = api.http.get('/protected')
  await refreshReady
  tokenStore.replace({ accessToken: 'account-b-token', user: { id: 'user-b' } })
  releaseRefresh()

  await assert.rejects(oldRequest)
  assert.equal(protectedCalls, 1)
  assert.equal(tokenStore.getAccessToken(), 'account-b-token')
})

test('does not retry auth endpoints after 401', async t => {
  let refreshCalls = 0
  const server = await listen((request, response) => {
    if (request.url === '/api/auth/refresh') refreshCalls += 1
    json(response, 401, { success: false, error: { code: 'INVALID_CREDENTIALS', message: 'bad credentials' } })
  })
  t.after(server.close)
  const api = createApiClient({ baseURL: server.baseURL, platform: 'web', tokenStore: store() })

  await assert.rejects(api.auth.signIn({ username: 'user', password: 'bad' }))
  assert.equal(refreshCalls, 0)
})

test('does not refresh for 403, aborted requests, or more than one retry', async t => {
  let refreshCalls = 0
  let protectedCalls = 0
  const server = await listen(async (request, response) => {
    if (request.url === '/api/auth/refresh') {
      refreshCalls += 1
      return json(response, 200, { success: true, data: { accessToken: 'new-token', user: { id: 'user-a' } } })
    }
    if (request.url === '/api/forbidden') {
      return json(response, 403, { success: false, error: { code: 'FORBIDDEN', message: 'forbidden' } })
    }
    protectedCalls += 1
    if (request.url === '/api/aborted') {
      await new Promise(resolve => setTimeout(resolve, 40))
    }
    return json(response, 401, { success: false, error: { code: 'EXPIRED', message: 'expired' } })
  })
  t.after(server.close)
  const api = createApiClient({ baseURL: server.baseURL, platform: 'web', tokenStore: store() })

  await assert.rejects(api.http.get('/forbidden'), error => error.status === 403)
  const controller = new AbortController()
  const aborted = api.http.get('/aborted', { signal: controller.signal })
  await new Promise(resolve => setTimeout(resolve, 5))
  controller.abort()
  await assert.rejects(aborted)
  await assert.rejects(api.http.get('/always-unauthorized'))

  assert.equal(refreshCalls, 1)
  assert.equal(protectedCalls, 3)
})

test('mobile auth sends platform header and refresh token in request body', async t => {
  const requests = []
  const server = await listen(async (request, response) => {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    requests.push({
      url: request.url,
      platform: request.headers['x-client-platform'],
      body: Buffer.concat(chunks).toString()
    })
    if (request.url === '/api/auth/signin') {
      return json(response, 200, { success: true, data: {
        accessToken: 'mobile-access',
        refreshToken: 'mobile-refresh',
        user: { id: 'mobile-user' }
      } })
    }
    return json(response, 200, { success: true, data: {
      accessToken: 'mobile-access-2',
      refreshToken: 'mobile-refresh-2',
      user: { id: 'mobile-user' }
    } })
  })
  t.after(server.close)
  const tokenStore = store({ accessToken: null, userId: null, refreshToken: 'seed-refresh' })
  const api = createApiClient({ baseURL: server.baseURL, platform: 'mobile', tokenStore })

  await api.auth.signIn({ username: 'mobile', password: 'password' })
  await api.auth.refresh()
  assert.equal(api.http.defaults.withCredentials, false)
  assert.equal(requests[0].platform, 'mobile')
  assert.equal(requests[1].platform, 'mobile')
  assert.deepEqual(JSON.parse(requests[1].body), { refreshToken: 'mobile-refresh' })
})

test('web auth uses cookies and never sends refresh token in the body', async t => {
  let refreshBody
  const server = await listen(async (request, response) => {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    if (request.url === '/api/auth/signin') {
      return json(response, 200, { success: true, data: {
        accessToken: 'web-access',
        refreshToken: 'must-not-be-stored-on-web',
        user: { id: 'user-a' }
      } })
    }
    refreshBody = Buffer.concat(chunks).toString()
    return json(response, 200, { success: true, data: {
      accessToken: 'web-access-2',
      user: { id: 'user-a' }
    } })
  })
  t.after(server.close)
  const tokenStore = store()
  const api = createApiClient({ baseURL: server.baseURL, platform: 'web', tokenStore })

  await api.auth.signIn({ username: 'web', password: 'password' })
  assert.equal(tokenStore.getRefreshToken(), undefined)
  await api.auth.refresh()
  assert.equal(api.http.defaults.withCredentials, true)
  assert.equal(refreshBody, '{}')
})

test('wallet, payment and PIN endpoints read backend response shapes and pass headers', async t => {
  const requests = []
  const server = await listen(async (request, response) => {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const bodyStr = Buffer.concat(chunks).toString()
    requests.push({
      url: request.url,
      method: request.method,
      headers: request.headers,
      body: bodyStr ? JSON.parse(bodyStr) : undefined
    })

    if (request.url === '/api/wallets/me') {
      return json(response, 200, {
        success: true,
        data: {
          id: 42,
          userId: 'u-1',
          balance: '1000000.00',
          availableBalance: '950000.00',
          heldBalance: '50000.00',
          currency: 'VND',
          status: 'ACTIVE',
          kycTier: 1,
          createdAt: '2026-11-10T12:00:00Z',
          updatedAt: '2026-11-10T12:00:00Z'
        }
      })
    }
    if (request.url === '/api/wallets/me/ledger') {
      return json(response, 200, {
        success: true,
        data: {
          items: [{
            id: '9007199254740993',
            transactionId: '906379c9-6886-46fa-b03c-58ff085c4572',
            direction: 'DEBIT',
            transferType: 'P2P_TRANSFER',
            amount: '50000.00',
            balanceAfter: '950000.00',
            referenceId: 'payment:pay-123',
            note: null,
            createdAt: '2026-11-10T12:00:00Z'
          }],
          nextCursor: null
        }
      })
    }
    if (request.url === '/api/auth/pin/status') {
      assert.equal(request.headers['cache-control'], 'no-cache, no-store')
      return json(response, 200, {
        success: true,
        data: { hasPin: true, isLocked: true, remainingLockSeconds: 123 }
      })
    }
    if (request.url === '/api/payments/p2p/quote') {
      return json(response, 200, {
        success: true,
        data: { destinationUserId: 'target-uuid', amount: '50000', fee: 0, expiresAt: '2026-11-10T12:00:00Z' }
      })
    }
    if (request.url === '/api/payments/p2p/checkout') {
      return json(response, 201, {
        success: true,
        data: { id: 'pay-123', status: 'PENDING', holdExpiresAt: '2026-11-10T12:05:00Z', replayed: false }
      })
    }
    if (request.url === '/api/payments/pay-123/confirm') {
      return json(response, 200, {
        success: true,
        data: { status: 'SUCCESS' }
      })
    }
    if (request.url === '/api/payments/pay-123') {
      return json(response, 200, {
        success: true,
        data: {
          id: 'pay-123',
          userId: 'u-1',
          amount: '50000',
          status: 'REFUNDING',
          destinationUserId: null,
          createdAt: '2026-11-10T12:00:00Z',
          updatedAt: '2026-11-10T12:01:00Z'
        }
      })
    }
    if (request.url.startsWith('/api/users/lookup')) {
      return json(response, 200, {
        success: true,
        data: { authUserId: 'target-uuid', maskedName: 'N*** A' }
      })
    }
    return json(response, 404, { success: false, error: { code: 'NOT_FOUND', message: 'Not found' } })
  })
  t.after(server.close)

  const tokenStore = store({ accessToken: 'test-token', userId: 'u-1' })
  const api = createApiClient({ baseURL: server.baseURL, platform: 'web', tokenStore })

  // 1. wallet.getMe
  const wallet = await api.wallet.getMe()
  assert.equal(wallet.id, 42)
  assert.equal(wallet.balance, '1000000.00')
  const ledger = await api.wallet.getLedger()
  assert.equal(ledger.items[0].id, '9007199254740993')
  assert.equal(ledger.items[0].transferType, 'P2P_TRANSFER')
  assert.equal(ledger.items[0].note, null)
  assert.equal(ledger.nextCursor, null)
  assert.deepEqual(await api.pin.status(), { hasPin: true, isLocked: true, remainingLockSeconds: 123 })

  // 2. users.lookup
  const user = await api.users.lookup('0912345678')
  assert.equal(user.authUserId, 'target-uuid')

  // 3. payments.p2pQuote
  const quote = await api.payments.p2pQuote({ destinationUserId: 'target-uuid', amount: '50000' })
  assert.equal(quote.fee, 0)

  // 4. payments.p2pCheckout
  const checkout = await api.payments.p2pCheckout(
    { destinationUserId: 'target-uuid', amount: '50000', note: 'Tra tien ca phe' },
    'idempotency-key-uuid-123'
  )
  assert.equal(checkout.id, 'pay-123')
  const checkoutReq = requests.find(r => r.url === '/api/payments/p2p/checkout')
  assert.equal(checkoutReq.headers['idempotency-key'], 'idempotency-key-uuid-123')

  // 5. payments.confirm
  const confirm = await api.payments.confirm('pay-123', 'txn-token-jwt-secret')
  assert.equal(confirm.status, 'SUCCESS')
  const confirmReq = requests.find(r => r.url === '/api/payments/pay-123/confirm')
  assert.equal(confirmReq.headers['x-transaction-token'], 'txn-token-jwt-secret')
  const payment = await api.payments.getById(checkout.id)
  assert.equal(payment.status, 'REFUNDING')
  assert.equal(payment.destinationUserId, null)
})

test('PIN status distinguishes a new account from an existing PIN and rejects malformed flags', async t => {
  const statuses = [
    { hasPin: false, isLocked: false, remainingLockSeconds: 0 },
    { hasPin: 'false', isLocked: false, remainingLockSeconds: 0 },
  ]
  const server = await listen((_request, response) => json(response, 200, { success: true, data: statuses.shift() }))
  t.after(server.close)
  const api = createApiClient({ baseURL: server.baseURL, platform: 'mobile', tokenStore: store() })
  assert.equal((await api.pin.status()).hasPin, false)
  await assert.rejects(api.pin.status(), { code: 'PIN_STATUS_INVALID' })
})

test('mobile PIN calls keep leading zeroes, bind verification to the checkout, and never replay confirmation', async t => {
  const calls = []
  const server = await listen(async (request, response) => {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const raw = Buffer.concat(chunks).toString()
    calls.push([request.url, raw ? JSON.parse(raw) : undefined])

    if (request.url === '/api/auth/refresh') {
      return json(response, 200, {
        success: true,
        data: { accessToken: 'pin-access-new', refreshToken: 'pin-refresh-new', user: { id: 'user-a' } }
      })
    }
    if (request.url === '/api/auth/pin/status') {
      if (request.headers.authorization !== 'Bearer pin-access-new') {
        return json(response, 401, { success: false, error: { code: 'TOKEN_EXPIRED' } })
      }
      return json(response, 200, { success: true, data: { hasPin: true, isLocked: false, remainingLockSeconds: 0 } })
    }
    if (request.url === '/api/auth/pin/verify') {
      return json(response, 200, { success: true, data: { transactionToken: 'single-use-test', expiresIn: 60 } })
    }
    if (request.url.endsWith('/confirm')) {
      assert.equal(request.headers['x-transaction-token'], 'single-use-test')
      return json(response, 401, { success: false, error: { code: 'TXN_TOKEN_EXPIRED' } })
    }
    return json(response, 200, { success: true, data: { message: 'Updated' } })
  })
  t.after(server.close)
  const tokenStore = store({ refreshToken: 'pin-refresh' })
  const api = createApiClient({ baseURL: server.baseURL, platform: 'mobile', tokenStore })

  assert.equal((await api.pin.status()).hasPin, true)
  await api.pin.setup({ pin: '012345', confirmPin: '012345' })
  await api.pin.change({ oldPin: '012345', newPin: '023456', confirmNewPin: '023456' })
  const proof = await api.pin.verify({ pin: '023456', paymentId: 'payment-a', amount: '15000' })
  assert.equal(proof.expiresIn, 60)
  await assert.rejects(api.payments.confirm('payment-a', proof.transactionToken), { code: 'TXN_TOKEN_EXPIRED' })
  assert.deepEqual(calls, [
    ['/api/auth/pin/status', undefined],
    ['/api/auth/refresh', { refreshToken: 'pin-refresh' }],
    ['/api/auth/pin/status', undefined],
    ['/api/auth/pin/setup', { pin: '012345', confirmPin: '012345' }],
    ['/api/auth/pin/change', { oldPin: '012345', newPin: '023456', confirmNewPin: '023456' }],
    ['/api/auth/pin/verify', { pin: '023456', paymentId: 'payment-a', amount: '15000' }],
    ['/api/payments/payment-a/confirm', {}]
  ])
})

test('mobile QR approval sends only the scanned fields and skips cancelled or unauthenticated requests', async t => {
  const qrId = '89b7dcc3-c412-4ed4-a851-b5662c67066a'
  const nonce = 'a'.repeat(64)
  const observed = []
  const server = await listen(async (request, response) => {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    observed.push({
      url: request.url, body: JSON.parse(Buffer.concat(chunks).toString()),
      platform: request.headers['x-client-platform'], authorization: request.headers.authorization,
      pollSecret: request.headers['x-poll-secret']
    })
    return json(response, 200, { success: true, data: { message: 'Approved' } })
  })
  t.after(server.close)
  const tokenStore = store()
  const api = createApiClient({ baseURL: server.baseURL, platform: 'mobile', tokenStore })

  const controller = new AbortController()
  controller.abort()
  await assert.rejects(api.auth.confirmQrLogin({ qrId, nonce }, controller.signal), { code: 'QR_CANCELLED' })
  await assert.rejects(api.auth.confirmQrLogin({ qrId: 'invalid', nonce }), { code: 'QR_INVALID' })
  await api.auth.confirmQrLogin({ qrId, nonce, pollSecret: 'web-only', expiresAt: 'test-only' })
  tokenStore.clear()
  await assert.rejects(api.auth.confirmQrLogin({ qrId, nonce }), { code: 'UNAUTHORIZED' })
  assert.deepEqual(observed, [{
    url: '/api/auth/qr-login/confirm', body: { qrId, nonce },
    platform: 'mobile', authorization: 'Bearer old-token', pollSecret: undefined
  }])
})

test('mobile QR approval cannot switch to a different account before the request or accept a stale response', async t => {
  const payload = { qrId: '89b7dcc3-c412-4ed4-a851-b5662c67066a', nonce: 'b'.repeat(64) }
  const tokenStore = store()
  let requests = 0
  const server = await listen((request, response) => {
    requests++
    assert.equal(request.headers.authorization, 'Bearer account-b')
    tokenStore.replace({ accessToken: 'account-c', user: { id: 'user-c' } })
    return json(response, 200, { success: true, data: { message: 'Approved' } })
  })
  t.after(server.close)
  const api = createApiClient({ baseURL: server.baseURL, platform: 'mobile', tokenStore })

  const first = api.auth.confirmQrLogin(payload)
  tokenStore.replace({ accessToken: 'account-b', user: { id: 'user-b' } })
  await assert.rejects(first, { code: 'SESSION_CHANGED' })
  assert.equal(requests, 0)
  await assert.rejects(api.auth.confirmQrLogin(payload), { code: 'SESSION_CHANGED' })
  assert.equal(requests, 1)
})

test('signout sends the refresh token in the mobile body and leaves Web cookie-based', async t => {
  const requests = []
  const server = await listen(async (request, response) => {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    requests.push({
      platform: request.headers['x-client-platform'],
      body: JSON.parse(Buffer.concat(chunks).toString()),
    })
    return json(response, 200, { success: true, data: null })
  })
  t.after(server.close)

  for (const platform of ['mobile', 'web']) {
    const tokenStore = store({ accessToken: 'access-test', refreshToken: 'refresh-test', userId: 'u-1' })
    const api = createApiClient({ baseURL: server.baseURL, platform, tokenStore })
    await api.auth.signOut()
    assert.ok(!tokenStore.getAccessToken())
  }
  assert.deepEqual(requests, [
    { platform: 'mobile', body: { refreshToken: 'refresh-test' } },
    { platform: undefined, body: {} },
  ])
})

test('error classification captures LIMIT_EXCEEDED details, timeout and network', async t => {
  const server = await listen((request, response) => {
    if (request.url === '/api/limit-error') {
      return json(response, 422, {
        success: false,
        error: {
          code: 'LIMIT_EXCEEDED',
          message: 'Vượt hạn mức',
          details: { limitType: 'PER_TXN', limit: '200000', used: '0', remaining: '200000', kycTier: 0 }
        }
      })
    }
    if (request.url === '/api/slow') {
      // do not answer to cause client timeout
      return
    }
  })
  t.after(server.close)

  const tokenStore = store({ accessToken: 'test-token', userId: 'u-1' })
  const api = createApiClient({ baseURL: server.baseURL, platform: 'web', tokenStore, timeoutMs: 50 })

  // 1. LIMIT_EXCEEDED
  await assert.rejects(
    () => api.http.get('/limit-error').then(r => unwrap(r.data)),
    (err) => {
      assert.equal(err instanceof ApiError, true)
      assert.equal(err.code, 'LIMIT_EXCEEDED')
      assert.equal(err.status, 422)
      assert.equal(err.details?.limitType, 'PER_TXN')
      assert.equal(err.details?.limit, '200000')
      return true
    }
  )

  // 2. TIMEOUT
  await assert.rejects(
    () => api.http.get('/slow'),
    (err) => {
      assert.equal(err instanceof ApiError, true)
      assert.equal(err.isTimeout, true)
      assert.equal(err.code, 'TIMEOUT')
      return true
    }
  )
})

test('profile, kyc, merchant QR verify, QR login confirm, and MERCHANT quote/checkout work properly', async t => {
  const requests = []
  const server = await listen((request, response) => {
    const chunks = []
    request.on('data', chunk => chunks.push(chunk))
    request.on('end', () => {
      const rawBody = Buffer.concat(chunks).toString('utf8')
      requests.push({
        method: request.method,
        url: request.url,
        headers: request.headers,
        rawBody
      })
      if (request.url === '/api/users/me' && request.method === 'GET') {
        return json(response, 200, {
          success: true,
          data: {
            id: 'profile-1',
            authUserId: 'auth-1',
            email: 'huu@example.com',
            fullName: null,
            phone: null,
            address: null,
            kycStatus: 'NONE',
            kycTier: 0,
            idNumber: null,
            hasKycDocument: false,
            createdAt: '2026-11-29T00:00:00Z',
            updatedAt: '2026-11-29T00:00:00Z',
            version: 0
          }
        })
      }
      if (request.url === '/api/users/by-auth/auth-1' && request.method === 'PUT') {
        return json(response, 200, {
          success: true,
          data: {
            id: 'profile-1',
            authUserId: 'auth-1',
            email: 'huu@example.com',
            fullName: 'Nguyen Huu',
            phone: null,
            address: null,
            kycStatus: 'NONE',
            kycTier: 0,
            idNumber: null,
            hasKycDocument: false,
            createdAt: '2026-11-29T00:00:00Z',
            updatedAt: '2026-11-29T01:00:00Z',
            version: 1
          }
        })
      }
      if (request.url === '/api/users/me/kyc' && request.method === 'GET') {
        return json(response, 200, {
          success: true,
          data: { kycStatus: 'REJECTED', kycTier: 0, hasKycDocument: true, kycRejectReason: 'Ảnh mờ' }
        })
      }
      if (request.url === '/api/users/kyc/documents' && request.method === 'POST') {
        return json(response, 202, {
          success: true,
          data: {
            id: 'profile-1',
            authUserId: 'auth-1',
            email: 'huu@example.com',
            fullName: 'Nguyen Huu',
            phone: null,
            address: null,
            kycStatus: 'PENDING',
            kycTier: 0,
            idNumber: '079200001234',
            hasKycDocument: true,
            createdAt: '2026-11-29T00:00:00Z',
            updatedAt: '2026-11-29T02:00:00Z',
            version: 2
          }
        })
      }
      if (request.url === '/api/merchants/qr/verify' && request.method === 'POST') {
        return json(response, 200, {
          success: true,
          data: {
            verified: true,
            merchantId: 'merchant-1',
            merchantOwnerAuthUserId: 'owner-auth-1',
            businessName: 'Cafe FinVault',
            merchantStatus: 'APPROVED',
            outletId: 'outlet-1',
            outletCode: 'Q1-COUNTER',
            outletName: 'Quầy 1',
            issuedAt: 1700000000000,
            expiresAt: null,
            paymentDestination: {
              destinationUserId: 'merchant-1',
              destinationOwnerType: 'MERCHANT'
            }
          }
        })
      }
      if (request.url === '/api/auth/qr-login/confirm' && request.method === 'POST') {
        return json(response, 200, { success: true, data: { status: 'APPROVED' } })
      }
      if (request.url === '/api/payments/p2p/quote' && request.method === 'POST') {
        return json(response, 200, {
          success: true,
          data: {
            destinationUserId: 'merchant-1',
            destinationOwnerType: 'MERCHANT',
            amount: '50000',
            fee: 0,
            expiresAt: '2026-11-29T02:01:00Z'
          }
        })
      }
      if (request.url === '/api/payments/p2p/checkout' && request.method === 'POST') {
        return json(response, 201, {
          success: true,
          data: { id: 'pay-m-1', status: 'PENDING', holdExpiresAt: '2026-11-29T02:05:00Z', replayed: false }
        })
      }
      if (request.url === '/api/payments/topups' && request.method === 'POST') {
        return json(response, 201, {
          success: true,
          data: {
            topupId: 'topup-uuid-1',
            paymentUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_TxnRef=NAP123456'
          }
        })
      }
      if (request.url === '/api/payments/topups/topup-uuid-1' && request.method === 'GET') {
        return json(response, 200, {
          success: true,
          data: {
            id: 'topup-uuid-1',
            amount: '100000.00',
            code: 'NAP123456',
            status: 'PENDING',
            expiresAt: '2026-11-29T03:00:00Z'
          }
        })
      }
      if (request.url === '/api/payments/topups' && request.method === 'GET') {
        return json(response, 200, {
          success: true,
          data: [
            {
              id: 'topup-uuid-1',
              amount: '100000.00',
              code: 'NAP123456',
              status: 'PENDING',
              expiresAt: '2026-11-29T03:00:00Z'
            }
          ]
        })
      }
      if (request.url === '/api/funding/cash-out' && request.method === 'POST') {
        return json(response, 201, {
          success: true,
          data: {
            id: 'cashout-uuid-1',
            userId: 'auth-1',
            amount: '50000',
            destination: null,
            status: 'REQUESTED',
            failureReason: null,
            createdAt: '2026-12-01T00:00:00Z',
            updatedAt: '2026-12-01T00:00:00Z'
          }
        })
      }
      if (request.url === '/api/funding/cash-out/cashout-uuid-1/confirm' && request.method === 'POST') {
        return json(response, 200, {
          success: true,
          data: {
            id: 'cashout-uuid-1',
            userId: 'auth-1',
            amount: '50000',
            destination: null,
            status: 'SUCCEEDED',
            failureReason: null,
            createdAt: '2026-12-01T00:00:00Z',
            updatedAt: '2026-12-01T00:01:00Z'
          }
        })
      }
      if (request.url === '/api/funding/cash-out/cashout-uuid-1' && request.method === 'GET') {
        return json(response, 200, {
          success: true,
          data: {
            id: 'cashout-uuid-1',
            userId: 'auth-1',
            amount: '50000',
            destination: null,
            status: 'PAYOUT_PENDING',
            failureReason: null,
            createdAt: '2026-12-01T00:00:00Z',
            updatedAt: '2026-12-01T00:01:00Z'
          }
        })
      }
      return json(response, 404, { success: false, error: { code: 'NOT_FOUND', message: 'Not found' } })
    })
  })
  t.after(server.close)

  const api = createApiClient({
    baseURL: server.baseURL,
    platform: 'mobile',
    tokenStore: store({ accessToken: 'mobile-token', userId: 'auth-1' })
  })

  const me = await api.users.getMe()
  assert.equal(me.id, 'profile-1')
  assert.equal(me.authUserId, 'auth-1')
  assert.equal(me.phone, null)

  const updated = await api.users.updateProfile('auth-1', { fullName: 'Nguyen Huu' })
  assert.equal(updated.fullName, 'Nguyen Huu')
  assert.equal(updated.phone, null)
  const updateReq = requests.find(r => r.url === '/api/users/by-auth/auth-1')
  assert.deepEqual(JSON.parse(updateReq.rawBody), { fullName: 'Nguyen Huu' })

  const kycStatus = await api.users.getMyKyc()
  assert.equal(kycStatus.kycStatus, 'REJECTED')
  assert.equal(kycStatus.kycRejectReason, 'Ảnh mờ')

  const form = new FormData()
  form.append('idNumber', '079200001234')
  form.append('front', new Blob(['a'], { type: 'image/png' }), 'front.png')
  form.append('back', new Blob(['b'], { type: 'image/jpeg' }), 'back.jpg')
  const kycSubmitted = await api.users.submitKyc(form)
  assert.equal(kycSubmitted.kycStatus, 'PENDING')

  const qrVerified = await api.merchants.verifyQr('abc.def')
  assert.equal(qrVerified.merchantId, 'merchant-1')
  assert.equal(qrVerified.paymentDestination.destinationOwnerType, 'MERCHANT')

  const qrLogin = await api.auth.confirmQr({ qrId: 'qr-1', nonce: 'nonce-1' })
  assert.equal(qrLogin.status, 'APPROVED')

  const quote = await api.payments.p2pQuote({
    destinationUserId: 'merchant-1',
    destinationOwnerType: 'MERCHANT',
    amount: '50000'
  })
  assert.equal(quote.fee, 0)
  assert.equal(quote.destinationOwnerType, 'MERCHANT')

  const checkout = await api.payments.p2pCheckout(
    {
      destinationUserId: qrVerified.paymentDestination.destinationUserId,
      destinationOwnerType: qrVerified.paymentDestination.destinationOwnerType,
      amount: '50000'
    },
    'idem-merchant-1'
  )
  assert.equal(checkout.id, 'pay-m-1')

  const createdTopup = await api.topups.create('100000', 'idem-topup-uuid-1')
  assert.equal(createdTopup.topupId, 'topup-uuid-1')
  const topupCreateReq = requests.find(r => r.url === '/api/payments/topups' && r.method === 'POST')
  assert.equal(topupCreateReq.headers['idempotency-key'], 'idem-topup-uuid-1')
  assert.deepEqual(JSON.parse(topupCreateReq.rawBody), { amount: '100000' })

  const topupStatus = await api.topups.getById('topup-uuid-1')
  assert.equal(topupStatus.status, 'PENDING')
  assert.equal(topupStatus.code, 'NAP123456')

  const topupHistory = await api.topups.list()
  assert.equal(topupHistory.length, 1)

  const createdCashOut = await api.cashout.create({ amount: '50000' }, 'idem-cashout-uuid-1')
  assert.equal(createdCashOut.id, 'cashout-uuid-1')
  assert.equal(createdCashOut.status, 'REQUESTED')
  const cashOutCreateReq = requests.find(r => r.url === '/api/funding/cash-out' && r.method === 'POST')
  assert.equal(cashOutCreateReq.headers['idempotency-key'], 'idem-cashout-uuid-1')
  assert.deepEqual(JSON.parse(cashOutCreateReq.rawBody), { amount: '50000' })

  const confirmedCashOut = await api.cashout.confirm('cashout-uuid-1', 'txn-token-cashout')
  assert.equal(confirmedCashOut.status, 'SUCCEEDED')
  const cashOutConfirmReq = requests.find(r => r.url === '/api/funding/cash-out/cashout-uuid-1/confirm')
  assert.equal(cashOutConfirmReq.headers['x-transaction-token'], 'txn-token-cashout')

  const polledCashOut = await api.cashout.getById('cashout-uuid-1')
  assert.equal(polledCashOut.status, 'PAYOUT_PENDING')
})
