import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import test from 'node:test'
import type { ChannelModel, ConfirmChannel, Options } from 'amqplib'
import { RabbitMqPublisher, rabbitmqConfig } from '../src/adapters/out/rabbitmq-publisher.ts'
import type { UserOutboxEvent } from '../src/application/relay-user-outbox.ts'

const env = {
  RABBITMQ_HOST: 'rabbitmq',
  RABBITMQ_DEFAULT_USER: 'test-user',
  RABBITMQ_DEFAULT_PASS: 'test-password'
}
const config = rabbitmqConfig(env)
const event: UserOutboxEvent = {
  id: '00000000-0000-4000-8000-000000000001',
  eventType: 'otp.requested.v2',
  occurredAt: new Date('2026-12-31T12:00:00Z'),
  expiresAt: new Date(Date.now() + 300000),
  payload: { email: 'user@example.com' }
}
const signal = new AbortController().signal

type Send = {
  exchange: string
  key: string
  body: Buffer
  options: Options.Publish
  confirm: (error?: Error | null) => void
}

class FakeChannel extends EventEmitter {
  readonly sent: Send[] = []
  onPublish: (send: Send) => void = (send) => send.confirm(null)
  writable = true

  publish(
    exchange: string,
    key: string,
    body: Buffer,
    options: Options.Publish,
    confirm: Send['confirm']
  ) {
    const send = { exchange, key, body, options, confirm }
    this.sent.push(send)
    this.onPublish(send)
    return this.writable
  }
}

class FakeConnection extends EventEmitter {
  readonly channel = new FakeChannel()
  closes = 0

  async createConfirmChannel() {
    return this.channel as unknown as ConfirmChannel
  }

  async close() {
    this.closes++
    this.channel.emit('close')
    this.emit('close')
  }

  asModel() {
    return this as unknown as ChannelModel
  }
}

test('reuses existing RabbitMQ credentials and validates port configuration', () => {
  assert.equal(config.hostname, 'rabbitmq')
  assert.equal(config.port, 5672)
  assert.equal(config.heartbeat, 10)
  assert.equal(rabbitmqConfig({ ...env, RABBITMQ_PORT: '5673' }).port, 5673)
  for (const key of Object.keys(env)) {
    assert.throws(() => rabbitmqConfig({ ...env, [key]: '' }), /Missing RabbitMQ/)
  }
  assert.throws(() => rabbitmqConfig({ ...env, RABBITMQ_PORT: '0' }), /Invalid RABBITMQ_PORT/)
})

test('publishes durable mandatory messages with stable ID and event envelope only on positive confirmation', async (t) => {
  const connection = new FakeConnection()
  let connects = 0
  const publisher = new RabbitMqPublisher(config, async () => {
    connects++
    return connection.asModel()
  })
  t.after(() => publisher.close())

  let capture: (send: Send) => void = () => {}
  const published = new Promise<Send>((resolve) => {
    capture = resolve
  })
  connection.channel.onPublish = capture
  connection.channel.writable = false
  let completed = false

  const result = publisher.publish(event, signal).then(() => {
    completed = true
  })
  const send = await published
  assert.equal(completed, false)
  assert.equal(send.exchange, 'users.events')
  assert.equal(send.key, event.eventType)
  assert.equal(send.options.mandatory, true)
  assert.equal(send.options.persistent, true)
  assert.ok(Number(send.options.expiration) > 0 && Number(send.options.expiration) <= 300000)
  assert.equal(send.options.messageId, event.id)
  assert.equal(send.options.contentType, 'application/json')
  assert.deepEqual(JSON.parse(send.body.toString()), {
    event_id: event.id,
    event_type: event.eventType,
    occurred_at: event.occurredAt.toISOString(),
    payload: event.payload
  })

  send.confirm(null)
  await result
  connection.channel.onPublish = (next) => next.confirm(null)
  await publisher.publish({ ...event, id: 'new-id' }, signal)
  assert.equal(connects, 1)
  assert.equal(connection.channel.sent.length, 2)
})

test('mandatory return is rejected even if RabbitMQ also sends a positive confirm', async (t) => {
  const first = new FakeConnection()
  const second = new FakeConnection()
  const connections = [first, second]
  const publisher = new RabbitMqPublisher(
    config,
    async () => connections.shift()?.asModel() ?? assert.fail('unexpected connection')
  )
  t.after(() => publisher.close())

  first.channel.onPublish = (send) => {
    first.channel.emit('return', { properties: { messageId: event.id } })
    send.confirm(null)
  }
  await assert.rejects(publisher.publish(event, signal), /publication failed/)
  assert.equal(first.closes, 1)

  await publisher.publish(event, signal)
  assert.equal(second.channel.sent[0].options.messageId, event.id)
})

test('negative broker confirmation retires the connection and retries on a new session', async (t) => {
  const first = new FakeConnection()
  const second = new FakeConnection()
  const connections = [first, second]
  const publisher = new RabbitMqPublisher(
    config,
    async () => connections.shift()?.asModel() ?? assert.fail('unexpected connection')
  )
  t.after(() => publisher.close())

  first.channel.onPublish = (send) => send.confirm(new Error('nack'))
  await assert.rejects(publisher.publish(event, signal), /publication failed/)
  assert.equal(first.closes, 1)

  await publisher.publish(event, signal)
  assert.equal(second.channel.sent.length, 1)
})

test('broker connection failure is retried on the next publication', async (t) => {
  let attempts = 0
  const connection = new FakeConnection()
  const publisher = new RabbitMqPublisher(config, async () => {
    if (++attempts === 1) throw new Error('broker down')
    return connection.asModel()
  })
  t.after(() => publisher.close())

  await assert.rejects(publisher.publish(event, signal), /publication failed/)
  await publisher.publish(event, signal)
  assert.equal(attempts, 2)
})

test('publication timeout rejects and late confirms cannot acknowledge another attempt', async (t) => {
  const first = new FakeConnection()
  const second = new FakeConnection()
  const connections = [first, second]
  const publisher = new RabbitMqPublisher(
    config,
    async () => connections.shift()?.asModel() ?? assert.fail('unexpected connection'),
    30
  )
  t.after(() => publisher.close())

  first.channel.onPublish = () => {}
  await assert.rejects(publisher.publish(event, signal), /publication failed/)
  assert.equal(first.closes, 1)

  const sent = new Promise<Send>((resolve) => {
    second.channel.onPublish = resolve
  })
  let completed = false
  const retry = publisher.publish(event, signal).then(() => {
    completed = true
  })
  const secondSend = await sent
  first.channel.sent[0].confirm(null)
  await Promise.resolve()
  assert.equal(completed, false)
  secondSend.confirm(null)
  await retry
  assert.equal(completed, true)
})

test('cancellation of an in-flight publication closes the uncertain session', async () => {
  const connection = new FakeConnection()
  const publisher = new RabbitMqPublisher(config, async () => connection.asModel())
  const shutdown = new AbortController()
  const sent = new Promise<Send>((resolve) => {
    connection.channel.onPublish = resolve
  })

  const publication = publisher.publish(event, shutdown.signal)
  await sent
  shutdown.abort()
  await assert.rejects(publication, /publication failed/)
  assert.equal(connection.closes, 1)
})

test('idle channel close triggers reconnect before the next publication', async (t) => {
  const first = new FakeConnection()
  const second = new FakeConnection()
  const connections = [first, second]
  const publisher = new RabbitMqPublisher(
    config,
    async () => connections.shift()?.asModel() ?? assert.fail('unexpected connection')
  )
  t.after(() => publisher.close())

  await publisher.publish(event, signal)
  first.channel.emit('close')
  await publisher.publish(event, signal)
  assert.equal(first.closes, 1)
  assert.equal(second.channel.sent.length, 1)
})

test('closes a connection that finishes setup after cancellation', async () => {
  const connection = new FakeConnection()
  const shutdown = new AbortController()
  let finishConnection: (model: ChannelModel) => void = () => {}
  let entered: () => void = () => {}
  const started = new Promise<void>((resolve) => {
    entered = resolve
  })
  const publisher = new RabbitMqPublisher(config, async () => {
    entered()
    return new Promise<ChannelModel>((resolve) => {
      finishConnection = resolve
    })
  })

  const publication = publisher.publish(event, shutdown.signal)
  await started
  shutdown.abort()
  await assert.rejects(publication, /publication failed/)

  const closed = new Promise<void>((resolve) => connection.once('close', resolve))
  finishConnection(connection.asModel())
  await closed
  assert.equal(connection.closes, 1)
  assert.equal(connection.channel.sent.length, 0)
})

test('refuses an expired event before sending any AMQP message', async () => {
  const connection = new FakeConnection()
  const publisher = new RabbitMqPublisher(config, async () => connection.asModel())

  await assert.rejects(
    publisher.publish({ ...event, expiresAt: new Date(Date.now() - 1) }, signal),
    /publication failed/
  )
  assert.equal(connection.channel.sent.length, 0)
})
