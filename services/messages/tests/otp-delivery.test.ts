import assert from 'node:assert/strict'
import { createCipheriv, randomBytes, randomUUID } from 'node:crypto'
import test from 'node:test'
import { otpDecryptor, otpDeliveryKey } from '../src/adapters/out/otp-decryption.ts'
import { resendConfig, resendOtpSender } from '../src/adapters/out/resend.ts'
import { deliverOtpEmail, type PendingOtpEmail } from '../src/application/deliver-otp-email.ts'

const now = new Date('2026-12-31T12:00:00.000Z')
const key = Buffer.alloc(32, 7)
const config = { apiKey: 're_fake_test', from: 'Pedeo <login@example.com>' }
const providerId = randomUUID()
const signal = () => new AbortController().signal
const unexpected = (): never => assert.fail('unexpected call')

function job(code = '001234'): PendingOtpEmail {
  const eventId = randomUUID()
  const challengeId = randomUUID()
  const email = 'test@example.com'
  const expiresAt = new Date(now.getTime() + 300_000)
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(
    Buffer.from(
      JSON.stringify(['pedeo.otp.delivery.v1', challengeId, email, expiresAt.toISOString()])
    )
  )
  const ciphertext = Buffer.concat([cipher.update(code), cipher.final()])
  return {
    eventId,
    challengeId,
    email,
    occurredAt: now,
    expiresAt,
    attempts: 0,
    delivery: {
      algorithm: 'A256GCM',
      iv: iv.toString('base64'),
      ciphertext: ciphertext.toString('base64'),
      tag: cipher.getAuthTag().toString('base64')
    }
  }
}

function mail() {
  const item = job()
  return {
    challengeId: item.challengeId,
    recipient: item.email,
    expiresAt: item.expiresAt,
    code: '001234'
  }
}

test('validates config without requiring credentials for a disabled worker', () => {
  assert.equal(resendConfig({}), undefined)
  assert.deepEqual(
    resendConfig({ RESEND_API_KEY: config.apiKey, RESEND_FROM_EMAIL: config.from }),
    config
  )
  assert.throws(() => resendConfig({ RESEND_API_KEY: config.apiKey }), /RESEND_FROM_EMAIL/)
  assert.throws(() => resendConfig({ RESEND_FROM_EMAIL: config.from }), /RESEND_API_KEY/)
  assert.throws(
    () => resendConfig({ RESEND_API_KEY: 'key\n', RESEND_FROM_EMAIL: config.from }),
    /RESEND_API_KEY/
  )
  assert.throws(
    () =>
      resendConfig({ RESEND_API_KEY: config.apiKey, RESEND_FROM_EMAIL: 'from\nextra@example.com' }),
    /RESEND_FROM_EMAIL/
  )
  assert.deepEqual(otpDeliveryKey(key.toString('hex')), key)
  assert.throws(() => otpDeliveryKey(undefined), /OTP_DELIVERY_KEY/)
  assert.throws(() => otpDeliveryKey('not-a-key'), /OTP_DELIVERY_KEY/)
})

test('decrypts the Users AES-GCM contract and preserves leading zeroes', () => {
  assert.equal(otpDecryptor(key)(job()), '001234')
})

test('rejects tampered ciphertext, IV, tag, authenticated context, wrong key and non-numeric codes', () => {
  const item = job()
  const decrypt = otpDecryptor(key)
  for (const altered of [
    { ...item, challengeId: randomUUID() },
    { ...item, email: 'other@example.com' },
    { ...item, expiresAt: new Date(item.expiresAt.getTime() + 1) },
    { ...item, delivery: { ...item.delivery, tag: Buffer.alloc(16).toString('base64') } },
    { ...item, delivery: { ...item.delivery, iv: Buffer.alloc(12).toString('base64') } },
    { ...item, delivery: { ...item.delivery, ciphertext: Buffer.alloc(6).toString('base64') } },
    job('abcdef')
  ]) {
    assert.throws(() => decrypt(altered), /^Error: Invalid OTP delivery$/)
  }
  assert.throws(() => otpDecryptor(Buffer.alloc(32, 8))(item), /Invalid OTP delivery/)
})

test('expired or invalid jobs never reach the email provider', async () => {
  const item = job()
  const expired = deliverOtpEmail(unexpected, unexpected, signal(), () => item.expiresAt)
  assert.deepEqual(await expired(item), { kind: 'discarded', reason: 'expired' })
  const invalid = deliverOtpEmail(
    otpDecryptor(Buffer.alloc(32, 9)),
    unexpected,
    signal(),
    () => now
  )
  assert.deepEqual(await invalid(item), { kind: 'discarded', reason: 'invalid_delivery' })
})

test('checks expiration again after decrypting', async () => {
  const item = job()
  let time = now
  const process = deliverOtpEmail(
    () => {
      time = item.expiresAt
      return '001234'
    },
    unexpected,
    signal(),
    () => time
  )
  assert.deepEqual(await process(item), { kind: 'discarded', reason: 'expired' })
})

test('acceptance is recorded, permanent rejection is discarded, transient failure is retried', async () => {
  const item = job()
  const decrypt = otpDecryptor(key)
  const success = deliverOtpEmail(
    decrypt,
    async (email) => {
      assert.deepEqual(email, {
        challengeId: item.challengeId,
        recipient: item.email,
        code: '001234',
        expiresAt: item.expiresAt
      })
      return { kind: 'accepted', providerId }
    },
    signal(),
    () => now
  )
  assert.deepEqual(await success(item), { kind: 'sent', providerId })
  const rejected = deliverOtpEmail(
    decrypt,
    async () => ({ kind: 'rejected' }),
    signal(),
    () => now
  )
  assert.deepEqual(await rejected(item), { kind: 'discarded', reason: 'provider_rejected' })
  const retry = deliverOtpEmail(
    decrypt,
    async () => ({ kind: 'retry', retryAfterMs: 9000 }),
    signal(),
    () => now
  )
  assert.deepEqual(await retry(item), { kind: 'retry', delayMs: 9000 })
  const offline = deliverOtpEmail(
    decrypt,
    async () => {
      throw new Error('network outage')
    },
    signal(),
    () => now
  )
  assert.deepEqual(await offline({ ...item, attempts: 3 }), { kind: 'retry', delayMs: 8000 })
  assert.deepEqual(await offline({ ...item, attempts: 12 }), { kind: 'retry', delayMs: 30000 })
})

test('provider retry cannot exceed expiry, and an acceptance is preserved during shutdown', async () => {
  const item = job()
  const controller = new AbortController()
  const process = deliverOtpEmail(
    otpDecryptor(key),
    async () => ({ kind: 'retry', retryAfterMs: 10000 }),
    controller.signal,
    () => new Date(item.expiresAt.getTime() - 200)
  )
  assert.deepEqual(await process(item), { kind: 'retry', delayMs: 200 })
  const accepting = deliverOtpEmail(
    otpDecryptor(key),
    async () => {
      controller.abort()
      return { kind: 'accepted', providerId }
    },
    controller.signal,
    () => now
  )
  assert.deepEqual(await accepting(item), { kind: 'sent', providerId })
  assert.deepEqual(await accepting(item), { kind: 'cancelled' })
})

test('sends a deterministic Resend request with the same idempotency key on retry', async () => {
  const calls: { url: string; body: string; headers: Headers }[] = []
  const fake: typeof fetch = async (url, options) => {
    assert.equal(options?.method, 'POST')
    assert.equal(options.redirect, 'error')
    assert.ok(options.signal)
    calls.push({
      url: String(url),
      body: String(options.body),
      headers: new Headers(options.headers)
    })
    return calls.length === 1
      ? new Response(null, { status: 503 })
      : Response.json({ id: providerId })
  }
  const send = resendOtpSender(config, fake, () => now.getTime())
  const email = mail()
  assert.equal((await send(email, signal())).kind, 'retry')
  assert.deepEqual(await send(email, signal()), { kind: 'accepted', providerId })
  const [first, second] = calls
  assert.equal(first.url, 'https://api.resend.com/emails')
  assert.equal(first.headers.get('authorization'), 'Bearer re_fake_test')
  assert.equal(first.headers.get('idempotency-key'), `pedeo/otp/${email.challengeId}`)
  assert.equal(second.headers.get('idempotency-key'), first.headers.get('idempotency-key'))
  assert.equal(second.body, first.body)
  const body = JSON.parse(first.body)
  assert.deepEqual(body.to, [email.recipient])
  assert.equal(body.from, config.from)
  assert.match(body.text, /001234/)
  assert.doesNotMatch(body.subject, /001234/)
})

test('honors rate limits and differentiates retryable and permanent Resend responses', async () => {
  const email = mail()
  const send = (response: Response) =>
    resendOtpSender(
      config,
      async () => response,
      () => now.getTime()
    )(email, signal())
  assert.deepEqual(
    await send(new Response(null, { status: 429, headers: { 'Retry-After': '12' } })),
    { kind: 'retry', retryAfterMs: 12000 }
  )
  assert.deepEqual(
    await send(Response.json({ name: 'concurrent_idempotent_requests' }, { status: 409 })),
    { kind: 'retry' }
  )
  assert.deepEqual(
    await send(Response.json({ name: 'invalid_idempotent_request' }, { status: 409 })),
    { kind: 'rejected' }
  )
  assert.deepEqual(await send(Response.json({ name: 'validation_error' }, { status: 403 })), {
    kind: 'rejected'
  })
  assert.deepEqual(await send(Response.json({ id: 'not-a-message-id' })), { kind: 'retry' })
  const offline = resendOtpSender(
    config,
    async () => {
      throw new Error('timeout')
    },
    () => now.getTime()
  )
  assert.deepEqual(await offline(email, signal()), { kind: 'retry' })
})

test('expired and cancelled requests do not call fetch', async () => {
  const email = mail()
  const send = resendOtpSender(config, unexpected, () => email.expiresAt.getTime())
  assert.deepEqual(await send(email, signal()), { kind: 'retry' })
  const controller = new AbortController()
  controller.abort()
  const cancelled = resendOtpSender(config, unexpected, () => now.getTime())
  assert.deepEqual(await cancelled(email, controller.signal), { kind: 'retry' })
})
