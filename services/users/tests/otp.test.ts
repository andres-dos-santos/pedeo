import assert from 'node:assert/strict'
import test from 'node:test'
import SwaggerParser from '@apidevtools/swagger-parser'
import { Ajv } from 'ajv'
import { buildApp } from '../src/adapters/in/http.ts'
import {
  type OtpChallengeStore,
  type OtpRequestedEvent,
  RequestOtp
} from '../src/application/request-otp.ts'
import type { OtpChallenge } from '../src/domain/otp-challenge.ts'
import { InvalidOtpEmail } from '../src/domain/otp-email.ts'

const email = 'user@example.com'
const challengeId = '00000000-0000-4000-8000-000000000001'
const createdAt = new Date('2026-12-31T12:00:00.000Z')
const expiresAt = new Date('2026-12-31T12:05:00.000Z')
const delivery = {
  algorithm: 'A256GCM' as const,
  iv: 'test-iv',
  ciphertext: 'protected',
  tag: 'test-tag'
}
const codeHash = 'a'.repeat(64)
const accepted = {
  data: { status: 'accepted', challengeId, expiresAt: expiresAt.toISOString() },
  metadata: {},
  error: null
}
const invalidRequest = {
  data: null,
  metadata: {},
  error: { code: 'invalid_request', message: 'Invalid request.' }
}

function setup(store: OtpChallengeStore) {
  let count = 0
  return new RequestOtp(
    store,
    {
      newId: () => `00000000-0000-4000-8000-${String(++count).padStart(12, '0')}`,
      protect: (context) => {
        assert.equal(context.expiresAt, expiresAt.toISOString())
        return { codeHash, delivery }
      }
    },
    () => createdAt
  )
}

test('creates a five-minute challenge and its protected event in one persistence call', async () => {
  const records: { challenge: OtpChallenge; event: OtpRequestedEvent }[] = []
  const request = setup({
    createWithEvent: async (challenge, event) => {
      records.push({ challenge, event })
    }
  })
  const response = await request.execute('User+tag@EXAMPLE.COM')
  assert.deepEqual(response, accepted.data)
  assert.deepEqual(records, [
    {
      challenge: {
        id: challengeId,
        email: 'User+tag@example.com',
        codeHash,
        createdAt,
        expiresAt,
        attempts: 0,
        usedAt: null
      },
      event: {
        type: 'otp.requested.v2',
        payload: {
          challenge_id: challengeId,
          email: 'User+tag@example.com',
          expires_at: expiresAt.toISOString(),
          delivery
        }
      }
    }
  ])
})

test('rejects invalid email addresses before creating a challenge', async () => {
  const request = setup({
    createWithEvent: async () => assert.fail('invalid email must not be persisted')
  })
  const invalid = [
    '',
    'user',
    'user@',
    '@example.com',
    'user@example',
    'user@example..com',
    'user@-example.com',
    'user@example-.com',
    'user..name@example.com',
    '.user@example.com',
    'user.@example.com',
    'user name@example.com',
    ' user@example.com',
    'user@example.com\n',
    'üser@example.com',
    'user@example.com\nBcc: attacker@example.com',
    `${'a'.repeat(65)}@example.com`,
    `user@${'a'.repeat(64)}.com`,
    `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(63)}.com`
  ]

  for (const address of invalid) {
    await assert.rejects(request.execute(address), InvalidOtpEmail, address)
  }
})

test('repeated requests create distinct challenge IDs without account lookup or authentication', async () => {
  const events: OtpRequestedEvent[] = []
  const request = setup({
    createWithEvent: async (_challenge, event) => {
      events.push(event)
    }
  })

  const first = await request.execute(email)
  const second = await request.execute(email)

  assert.notEqual(first.challengeId, second.challengeId)
  assert.equal(events[0].payload.challenge_id, first.challengeId)
  assert.equal(events[1].payload.challenge_id, second.challengeId)
  assert.equal(events[0].payload.email, email)
  assert.equal(events[1].payload.email, email)
})

test('fails when transactional persistence fails', async () => {
  const request = setup({
    createWithEvent: async () => {
      throw new Error('database unavailable')
    }
  })
  await assert.rejects(request.execute(email), /database unavailable/)
})

test('HTTP 202 returns challenge ID and expiry only after persistence succeeds', async (t) => {
  const events: OtpRequestedEvent[] = []
  const request = setup({
    createWithEvent: async (_challenge, event) => {
      events.push(event)
    }
  })
  const app = await buildApp('development', false, undefined, request)
  t.after(() => app.close())

  const response = await app.inject({
    method: 'POST',
    url: '/auth/otp/request',
    payload: { email }
  })
  assert.equal(response.statusCode, 202)
  assert.equal(response.headers['cache-control'], 'no-store')
  assert.deepEqual(response.json(), accepted)
  assert.deepEqual(events, [
    {
      type: 'otp.requested.v2',
      payload: { challenge_id: challengeId, email, expires_at: expiresAt.toISOString(), delivery }
    }
  ])

  const second = await app.inject({
    method: 'POST',
    url: '/auth/otp/request',
    payload: { email: 'different@example.com' }
  })
  assert.equal(second.statusCode, 202)
  assert.notEqual(second.json().data.challengeId, response.json().data.challengeId)
  assert.deepEqual(Object.keys(second.json().data).sort(), ['challengeId', 'expiresAt', 'status'])

  const spec = (await app.inject('/openapi.json')).json()
  await SwaggerParser.validate(structuredClone(spec))
  const operation = spec.paths['/auth/otp/request'].post
  assert.equal(operation.operationId, 'requestOtp')
  assert.deepEqual(operation.security, [])
  assert.deepEqual(Object.keys(operation.responses).sort(), [
    '202',
    '400',
    '413',
    '415',
    '500',
    '503'
  ])
  const media = operation.responses['202'].content['application/json']
  const validate = new Ajv({ validateFormats: false }).addKeyword('example').compile(media.schema)
  assert.ok(validate(response.json()), JSON.stringify(validate.errors))
  assert.deepEqual(response.json(), media.schema.example)
  assert.equal(validate({ ...accepted, extra: true }), false)
})

test('rejects malformed bodies and invalid emails before persisting a challenge', async (t) => {
  const request = setup({ createWithEvent: async () => assert.fail('must not be persisted') })
  const app = await buildApp('production', false, undefined, request)
  t.after(() => app.close())
  const payloads = [
    {},
    { email: 42 },
    { email: [email] },
    { email, otp: '123456' },
    { email: '' },
    { email: 'not-an-email' },
    { email: '.user@example.com' },
    { email: 'user@example' },
    { email: `${'a'.repeat(255)}@example.com` }
  ]

  for (const payload of payloads) {
    const response = await app.inject({ method: 'POST', url: '/auth/otp/request', payload })
    assert.equal(response.statusCode, 400, JSON.stringify(payload))
    assert.deepEqual(response.json(), invalidRequest)
  }

  const oversized = await app.inject({
    method: 'POST',
    url: '/auth/otp/request',
    payload: { email: 'x'.repeat(5000) }
  })
  assert.equal(oversized.statusCode, 413)
  assert.deepEqual(oversized.json(), invalidRequest)

  const unsupported = await app.inject({
    method: 'POST',
    url: '/auth/otp/request',
    headers: { 'content-type': 'application/octet-stream' },
    payload: email
  })
  assert.equal(unsupported.statusCode, 415)
  assert.deepEqual(unsupported.json(), invalidRequest)
})

test('returns a generic internal error if persistence fails', async (t) => {
  const request = setup({
    createWithEvent: async () => {
      throw new Error('private database error')
    }
  })
  const app = await buildApp('production', false, undefined, request)
  t.after(() => app.close())
  const response = await app.inject({
    method: 'POST',
    url: '/auth/otp/request',
    payload: { email }
  })
  assert.equal(response.statusCode, 500)
  assert.deepEqual(response.json(), {
    data: null,
    metadata: {},
    error: { code: 'internal_error', message: 'Internal server error.' }
  })
})

test('fails closed when OTP keys are not configured', async (t) => {
  const app = await buildApp('production')
  t.after(() => app.close())
  const result = await app.inject({ method: 'POST', url: '/auth/otp/request', payload: { email } })
  assert.equal(result.statusCode, 503)
  assert.deepEqual(result.json(), {
    data: null,
    metadata: {},
    error: { code: 'authentication_unavailable', message: 'Authentication unavailable.' }
  })
  assert.equal((await app.inject('/health')).statusCode, 200)
})
