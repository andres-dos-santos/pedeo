// Integration test against the disposable Messages database. All HTTP is intercepted.
import assert from 'node:assert/strict'
import { createCipheriv, randomBytes, randomUUID } from 'node:crypto'
import { otpDecryptor } from '../dist/src/adapters/out/otp-decryption.js'
import { otpDeliveryStore } from '../dist/src/adapters/out/postgres-otp-delivery.js'
import { resendOtpSender } from '../dist/src/adapters/out/resend.js'
import { deliverOtpEmail } from '../dist/src/application/deliver-otp-email.js'

export async function verifyDelivery(pool, { concurrent = true } = {}) {
  const key = randomBytes(32)
  const signal = new AbortController().signal
  const next = otpDeliveryStore(pool)
  const accepted = new Map()
  const requests = []
  let failAfterAcceptance = false
  let pause = null

  const fakeFetch = async (url, options) => {
    assert.equal(String(url), 'https://api.resend.com/emails')
    const body = JSON.parse(options.body)
    const idempotencyKey = new Headers(options.headers).get('idempotency-key')
    assert.deepEqual(body.to, ['otp-delivery-ci@example.com'])
    assert.match(body.text, /001234/)
    requests.push(idempotencyKey)
    const id = accepted.get(idempotencyKey) ?? randomUUID()
    accepted.set(idempotencyKey, id)
    if (pause) {
      pause.entered()
      await pause.release
    }
    if (failAfterAcceptance) {
      failAfterAcceptance = false
      return new Response(null, { status: 503, headers: { 'Retry-After': '20' } })
    }
    return Response.json({ id })
  }
  const process = deliverOtpEmail(
    otpDecryptor(key),
    resendOtpSender({ apiKey: 're_simulated', from: 'Pedeo <otp@example.com>' }, fakeFetch),
    signal
  )

  const rows = []
  async function create({ expired = false, invalid = false } = {}) {
    const eventId = randomUUID()
    const challengeId = randomUUID()
    const email = 'otp-delivery-ci@example.com'
    const occurredAt = new Date(Date.now() - (expired ? 360000 : 0))
    const expiresAt = new Date(occurredAt.getTime() + 300000)
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', key, iv)
    cipher.setAAD(Buffer.from(JSON.stringify(['pedeo.otp.delivery.v1', challengeId, email, expiresAt.toISOString()])))
    const ciphertext = Buffer.concat([cipher.update('001234'), cipher.final()])
    const delivery = { algorithm: 'A256GCM', iv: iv.toString('base64'), ciphertext: ciphertext.toString('base64'), tag: (invalid ? Buffer.alloc(16) : cipher.getAuthTag()).toString('base64') }
    await pool.query(
      'INSERT INTO public.otp_email_jobs(event_id,challenge_id,email,occurred_at,expires_at,delivery) VALUES($1,$2,$3,$4,$5,$6)',
      [eventId, challengeId, email, occurredAt, expiresAt, JSON.stringify(delivery)]
    )
    rows.push(eventId)
    return { eventId, challengeId }
  }

  const state = async (eventId) => (await pool.query('SELECT * FROM public.otp_email_jobs WHERE event_id=$1', [eventId])).rows[0]
  const due = (eventId) => pool.query('UPDATE public.otp_email_jobs SET next_attempt_at=clock_timestamp() WHERE event_id=$1', [eventId])

  try {
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM public.otp_email_jobs')).rows[0].n, 0, 'requires an empty test database')
    const first = await create()
    failAfterAcceptance = true
    assert.equal((await next(process)).kind, 'retry')
    const pending = await state(first.eventId)
    assert.equal(pending.sent_at, null)
    assert.equal(pending.attempt_count, 1)
    assert.ok(pending.next_attempt_at > pending.created_at)
    assert.equal(await next(process), 'empty')
    await due(first.eventId)
    assert.equal((await next(process)).kind, 'sent')
    assert.equal((await state(first.eventId)).resend_message_id, accepted.get(`pedeo/otp/${first.challengeId}`))
    assert.equal((await state(first.eventId)).attempt_count, 2)
    assert.deepEqual(requests.slice(0, 2), Array(2).fill(`pedeo/otp/${first.challengeId}`))
    assert.equal(accepted.size, 1)
    assert.equal(await next(process), 'empty')

    const expired = await create({ expired: true })
    assert.deepEqual(await next(process), { kind: 'discarded', reason: 'expired' })
    assert.equal((await state(expired.eventId)).discard_reason, 'expired')
    const invalid = await create({ invalid: true })
    assert.deepEqual(await next(process), { kind: 'discarded', reason: 'invalid_delivery' })
    assert.equal((await state(invalid.eventId)).discard_reason, 'invalid_delivery')
    assert.equal(requests.length, 2)

    // Acceptance by the provider followed by a failed local write must not cause a second email.
    const broken = await create()
    await pool.query("ALTER TABLE public.otp_email_jobs ADD CONSTRAINT ci_reject_otp_acceptance CHECK (event_id <> '" + broken.eventId + "' OR sent_at IS NULL)")
    try {
      await assert.rejects(next(process), /OTP delivery transaction failed/)
      assert.equal((await state(broken.eventId)).sent_at, null)
      assert.equal((await state(broken.eventId)).attempt_count, 0)
    } finally {
      await pool.query('ALTER TABLE public.otp_email_jobs DROP CONSTRAINT ci_reject_otp_acceptance')
    }
    assert.equal((await next(process)).kind, 'sent')
    assert.deepEqual(requests.slice(2, 4), Array(2).fill(`pedeo/otp/${broken.challengeId}`))
    assert.equal(accepted.size, 2)

    if (concurrent) {
      const parallel = await create()
      let entered
      const started = new Promise((resolve) => { entered = resolve })
      let release
      const released = new Promise((resolve) => { release = resolve })
      pause = { entered, release: released }
      const active = next(process)
      try {
        await Promise.race([started, active.then(() => { throw new Error('worker did not enter the provider') })])
        assert.equal(await next(process), 'empty', 'concurrent worker must skip the locked row')
      } finally {
        release()
        await active
      }
      pause = null
      assert.ok((await state(parallel.eventId)).sent_at)
      assert.equal(requests.filter((value) => value === `pedeo/otp/${parallel.challengeId}`).length, 1)
    }
    console.info('OTP delivery integration passed: retry, acceptance, expiry, authentication, rollback and stable provider idempotency')
  } finally {
    if (rows.length) await pool.query('DELETE FROM public.otp_email_jobs WHERE event_id = ANY($1::uuid[])', [rows])
  }
}
