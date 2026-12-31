import assert from 'node:assert/strict'
import test from 'node:test'
import SwaggerParser from '@apidevtools/swagger-parser'
import { Ajv } from 'ajv'
import { Pool } from 'pg'
import { buildApp } from '../src/adapters/in/http.ts'
import { PostgresUserOutbox } from '../src/adapters/out/postgres-outbox.ts'
import { type OtpRequestedEvent, RequestOtp } from '../src/application/request-otp.ts'
import { InvalidOtpEmail } from '../src/domain/otp-email.ts'

const email = 'user@example.com'
const accepted = { data: { status: 'accepted' }, metadata: {}, error: null }
const invalidRequest = {
  data: null,
  metadata: {},
  error: { code: 'invalid_request', message: 'Invalid request.' }
}

test('records an OTP request using only the normalized email', async () => {
  const events: OtpRequestedEvent[] = []
  const request = new RequestOtp({
    enqueue: async (event) => {
      events.push(event)
    }
  })

  await request.execute('User+tag@EXAMPLE.COM')

  assert.deepEqual(events, [
    { type: 'otp.requested.v1', payload: { email: 'User+tag@example.com' } }
  ])
})

test('rejects invalid email addresses without recording any event', async () => {
  const request = new RequestOtp({
    enqueue: async () => assert.fail('invalid email must not be persisted')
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

test('repeated requests are separate events, with no account lookup or authentication', async () => {
  const events: OtpRequestedEvent[] = []
  const request = new RequestOtp({
    enqueue: async (event) => {
      events.push(event)
    }
  })

  await request.execute(email)
  await request.execute(email)

  assert.deepEqual(events, [
    { type: 'otp.requested.v1', payload: { email } },
    { type: 'otp.requested.v1', payload: { email } }
  ])
})

test('fails when outbox persistence fails', async () => {
  const request = new RequestOtp({
    enqueue: async () => {
      throw new Error('database unavailable')
    }
  })

  await assert.rejects(request.execute(email), /database unavailable/)
})

test('Postgres outbox inserts the event type and payload using SQL parameters', async (t) => {
  const pool = new Pool()
  t.after(() => pool.end())
  const query = t.mock.method(pool, 'query', async () => ({ rows: [] }))

  await new PostgresUserOutbox(pool).enqueue({
    type: 'otp.requested.v1',
    payload: { email }
  })

  assert.equal(query.mock.callCount(), 1)
  const [sql, params] = query.mock.calls[0].arguments
  assert.match(String(sql), /INSERT INTO public\.user_outbox \(event_type, payload\)/)
  assert.match(String(sql), /VALUES \(\$1, \$2::jsonb\)/)
  assert.deepEqual(params, ['otp.requested.v1', JSON.stringify({ email })])
})

test('accepts only after outbox insertion and documents the HTTP 202 contract', async (t) => {
  const events: OtpRequestedEvent[] = []
  const request = new RequestOtp({
    enqueue: async (event) => {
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
  assert.deepEqual(events, [{ type: 'otp.requested.v1', payload: { email } }])

  const second = await app.inject({
    method: 'POST',
    url: '/auth/otp/request',
    payload: { email: 'different@example.com' }
  })
  assert.equal(second.statusCode, 202)
  assert.deepEqual(second.json(), accepted)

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
  const validate = new Ajv().addKeyword('example').compile(media.schema)
  assert.ok(validate(response.json()), JSON.stringify(validate.errors))
  assert.deepEqual(response.json(), media.schema.example)
  assert.equal(validate({ ...accepted, extra: true }), false)
})

test('rejects malformed bodies and invalid emails before persisting an event', async (t) => {
  const request = new RequestOtp({
    enqueue: async () => assert.fail('invalid request must not be persisted')
  })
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

test('returns an internal error instead of accepting an unpersisted request', async (t) => {
  const request = new RequestOtp({
    enqueue: async () => {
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

test('does not pretend to accept requests without an injected outbox', async (t) => {
  const app = await buildApp('production')
  t.after(() => app.close())
  const result = await app.inject({
    method: 'POST',
    url: '/auth/otp/request',
    payload: { email }
  })
  assert.equal(result.statusCode, 503)
  assert.deepEqual(result.json(), {
    data: null,
    metadata: {},
    error: { code: 'authentication_unavailable', message: 'Authentication unavailable.' }
  })
})
