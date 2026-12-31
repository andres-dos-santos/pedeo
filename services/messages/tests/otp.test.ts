import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import test from 'node:test'
import type { ConfirmChannel, ConsumeMessage } from 'amqplib'
import { Pool } from 'pg'
import { decodeOtp, forwardInvalid, handleOtpDelivery } from '../src/adapters/in/otp.ts'
import { otpEmailStore } from '../src/adapters/out/otp-email-jobs.ts'
import { processOtpRequest } from '../src/application/otp-requested.ts'

const now = new Date('2026-12-31T12:00:00.000Z')
const event = () => ({
  event_id: randomUUID(),
  event_type: 'otp.requested.v2',
  occurred_at: now.toISOString(),
  payload: {
    challenge_id: randomUUID(),
    email: 'Otp+test@example.com',
    expires_at: new Date(now.getTime() + 300000).toISOString(),
    delivery: {
      algorithm: 'A256GCM',
      iv: Buffer.alloc(12, 1).toString('base64'),
      ciphertext: Buffer.alloc(6, 2).toString('base64'),
      tag: Buffer.alloc(16, 3).toString('base64')
    }
  }
})

function message(e = event()): ConsumeMessage {
  return {
    content: Buffer.from(JSON.stringify(e)),
    fields: {
      consumerTag: 'test',
      deliveryTag: 1,
      redelivered: false,
      exchange: 'users.events',
      routingKey: 'otp.requested.v2'
    },
    properties: { messageId: e.event_id, type: 'otp.requested.v2', contentType: 'application/json' }
  } as ConsumeMessage
}

const signal = () => new AbortController().signal
const clock = () => now
const noWait = async () => {}
const unexpected = async (): Promise<never> => {
  throw new Error('unexpected call')
}

test('decodes exactly the v2 encrypted event and preserves its envelope', () => {
  const e = event()
  const m = message(e)
  assert.deepEqual(decodeOtp(m.content, e.event_id), {
    eventId: e.event_id,
    challengeId: e.payload.challenge_id,
    email: e.payload.email,
    occurredAt: now,
    expiresAt: new Date(e.payload.expires_at),
    delivery: e.payload.delivery
  })
  assert.equal(decodeOtp(m.content, randomUUID()), null)
  assert.equal(decodeOtp(m.content), null)
  assert.equal(decodeOtp(Buffer.from('not JSON'), e.event_id), null)
  assert.equal(decodeOtp(Buffer.alloc(8193), e.event_id), null)
})

test('rejects plaintext, unexpected fields, legacy events and malformed v2 values', () => {
  const e = event()
  const variants = [
    { ...e, event_type: 'otp.requested.v1' },
    { ...e, event_id: `${e.event_id}\n` },
    { ...e, occurred_at: '2026-12-31T12:00:00Z' },
    { ...e, payload: { ...e.payload, code: '123456' } },
    { ...e, payload: { ...e.payload, challenge_id: 'invalid' } },
    { ...e, payload: { ...e.payload, email: 'bad@example.com\n' } },
    { ...e, payload: { ...e.payload, email: 'bad@EXAMPLE.COM' } },
    { ...e, payload: { ...e.payload, expires_at: e.occurred_at } },
    { ...e, payload: { ...e.payload, expires_at: '2026-12-31T12:06:00.000Z' } },
    { ...e, payload: { ...e.payload, delivery: { ...e.payload.delivery, algorithm: 'none' } } },
    { ...e, payload: { ...e.payload, delivery: { ...e.payload.delivery, iv: 'wrong' } } },
    { ...e, payload: { ...e.payload, delivery: { ...e.payload.delivery, tag: 'wrong' } } },
    { ...e, payload: { ...e.payload, delivery: { ...e.payload.delivery, ciphertext: '123456' } } }
  ]
  for (const invalid of variants) {
    assert.equal(decodeOtp(Buffer.from(JSON.stringify(invalid)), invalid.event_id), null)
  }
})

test('acknowledges only after durable storage or a duplicate result', async () => {
  for (const result of ['saved', 'ignored'] as const) {
    const calls: string[] = []
    const outcome = await handleOtpDelivery(
      message(),
      async () => {
        calls.push('store')
        return result
      },
      unexpected,
      () => {
        calls.push('ack')
      },
      signal(),
      clock,
      noWait
    )
    assert.equal(outcome, result)
    assert.deepEqual(calls, ['store', 'ack'])
  }
})

test('does not store expired deliveries, including at the exact expiry boundary', async () => {
  const e = event()
  let acked = false
  assert.equal(
    await handleOtpDelivery(
      message(e),
      unexpected,
      unexpected,
      () => {
        acked = true
      },
      signal(),
      () => new Date(e.payload.expires_at),
      noWait
    ),
    'expired'
  )
  assert.equal(acked, true)
})

test('retries ambiguous writes with the same identifiers and bounded backoff', async () => {
  const m = message()
  const job = decodeOtp(m.content, m.properties.messageId)
  assert.ok(job)
  const delays: number[] = []
  const writes: string[] = []
  const result = await processOtpRequest(
    job,
    async (item) => {
      writes.push(item.eventId)
      if (writes.length < 4) throw new Error('database unavailable')
      return 'saved'
    },
    async (ms) => {
      delays.push(ms)
    },
    clock
  )
  assert.equal(result, 'saved')
  assert.deepEqual(delays, [1000, 2000, 4000])
  assert.deepEqual(writes, Array(4).fill(job.eventId))
})

test('does not start a write after expiration during retry backoff', async () => {
  const m = message()
  const job = decodeOtp(m.content, m.properties.messageId)
  assert.ok(job)
  let time = job.expiresAt.getTime() - 250
  let writes = 0
  const delays: number[] = []
  assert.equal(
    await processOtpRequest(
      job,
      async () => {
        writes++
        throw new Error('offline')
      },
      async (ms) => {
        delays.push(ms)
        time += ms
      },
      () => new Date(time)
    ),
    'expired'
  )
  assert.equal(writes, 1)
  assert.deepEqual(delays, [250])
})

test('leaves exhausted writes unacknowledged for requeue', async () => {
  let writes = 0
  let acked = false
  await assert.rejects(
    handleOtpDelivery(
      message(),
      async () => {
        writes++
        throw new Error('offline')
      },
      unexpected,
      () => {
        acked = true
      },
      signal(),
      clock,
      noWait
    ),
    /requeue/
  )
  assert.equal(writes, 4)
  assert.equal(acked, false)
})

test('cancellation while persistence is in progress leaves delivery unacknowledged', async () => {
  const controller = new AbortController()
  let acked = false
  assert.equal(
    await handleOtpDelivery(
      message(),
      async () => {
        controller.abort()
        return 'saved'
      },
      unexpected,
      () => {
        acked = true
      },
      controller.signal,
      clock,
      noWait
    ),
    'cancelled'
  )
  assert.equal(acked, false)
})

test('invalid messages use sanitized metadata; failed DLQ storage is not acknowledged', async () => {
  const m = message()
  m.content = Buffer.from(JSON.stringify({ email: 'secret@example.com', code: '123456' }))
  const calls: unknown[] = []
  assert.equal(
    await handleOtpDelivery(
      m,
      unexpected,
      async (invalid) => {
        calls.push(invalid)
      },
      () => {
        calls.push('ack')
      },
      signal(),
      clock,
      noWait
    ),
    'invalid'
  )
  assert.deepEqual(calls, [{ eventId: m.properties.messageId, reason: 'invalid-event' }, 'ack'])
  await assert.rejects(
    handleOtpDelivery(
      m,
      unexpected,
      unexpected,
      () => {
        assert.fail('must not ack')
      },
      signal(),
      clock,
      noWait
    )
  )
})

test('valid bodies with invalid AMQP metadata never reach the database', async () => {
  for (const prop of ['type', 'contentType', 'routingKey'] as const) {
    const m = message()
    if (prop === 'routingKey') m.fields.routingKey = 'wrong'
    else m.properties[prop] = 'wrong'
    assert.equal(
      await handleOtpDelivery(
        m,
        unexpected,
        async () => {},
        () => {},
        signal(),
        clock,
        noWait
      ),
      'invalid'
    )
  }
})

test('publishes only sanitized DLQ metadata with mandatory persistent confirmed delivery', async () => {
  const channel = new EventEmitter()
  const eventId = randomUUID()
  const mock = Object.assign(channel, {
    sendToQueue: (
      queue: string,
      body: Buffer,
      options: Record<string, unknown>,
      confirm: (error: Error | null) => void
    ) => {
      assert.equal(queue, 'messages.otp-requested.v2.dlq')
      assert.deepEqual(JSON.parse(body.toString()), {
        event_id: eventId,
        event_type: 'otp.requested.v2',
        reason: 'invalid-event'
      })
      assert.equal(options.mandatory, true)
      assert.equal(options.persistent, true)
      confirm(null)
      return true
    }
  })
  await forwardInvalid(
    mock as unknown as ConfirmChannel,
    { eventId, reason: 'invalid-event' },
    signal()
  )
  assert.equal(channel.listenerCount('return'), 0)
  const returned = Object.assign(new EventEmitter(), {
    sendToQueue: (
      _queue: string,
      _body: Buffer,
      _options: unknown,
      confirm: (error: Error | null) => void
    ) => {
      returned.emit('return')
      confirm(null)
      return true
    }
  })
  await assert.rejects(
    forwardInvalid(
      returned as unknown as ConfirmChannel,
      { eventId, reason: 'invalid-event' },
      signal()
    ),
    /RabbitMQ operation failed/
  )
  assert.equal(returned.listenerCount('return'), 0)
})

test('database adapter uses parameterized insert, database expiry gate and conflict-safe write', async (t) => {
  const pool = new Pool()
  const m = message()
  const job = decodeOtp(m.content, m.properties.messageId)
  assert.ok(job)
  const query = t.mock.method(pool, 'query', async () => ({ rowCount: 1 }))
  assert.equal(await otpEmailStore(pool)(job), 'saved')
  const args = query.mock.calls[0].arguments
  assert.match(String(args[0]), /WHERE \$5::timestamptz > clock_timestamp\(\)/)
  assert.match(String(args[0]), /ON CONFLICT DO NOTHING/)
  assert.deepEqual(args[1], [
    job.eventId,
    job.challengeId,
    job.email,
    job.occurredAt,
    job.expiresAt,
    JSON.stringify(job.delivery)
  ])
  query.mock.mockImplementation(async () => ({ rowCount: 0 }))
  assert.equal(await otpEmailStore(pool)(job), 'ignored')
  await pool.end()
})
