import amqp, { type ChannelModel, type ConfirmChannel, type Message, type Options } from 'amqplib'
import type { UserEventPublisher, UserOutboxEvent } from '../../application/relay-user-outbox.ts'

const exchange = 'users.events'
const defaultTimeoutMs = 5000

export function rabbitmqConfig(env: NodeJS.ProcessEnv): Options.Connect {
  const {
    RABBITMQ_HOST: hostname,
    RABBITMQ_DEFAULT_USER: username,
    RABBITMQ_DEFAULT_PASS: password
  } = env
  if (!hostname || !username || !password) throw new Error('Missing RabbitMQ configuration')

  const port = Number(env.RABBITMQ_PORT ?? 5672)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid RABBITMQ_PORT')

  return { protocol: 'amqp', hostname, port, username, password, vhost: '/', heartbeat: 10 }
}

function bounded<T>(promise: Promise<T>, timeoutMs: number, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error('RabbitMQ operation timed out')), timeoutMs)
    const aborted = () => finish(new Error('RabbitMQ operation cancelled'))
    const cleanup = () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', aborted)
    }
    const finish = (error: Error) => {
      cleanup()
      reject(error)
    }

    signal?.addEventListener('abort', aborted, { once: true })
    if (signal?.aborted) aborted()
    promise.then(
      (value) => {
        cleanup()
        resolve(value)
      },
      () => finish(new Error('RabbitMQ operation failed'))
    )
  })
}

async function closeConnection(connection: ChannelModel): Promise<void> {
  // Keep shutdown bounded even if the peer does not answer the AMQP close handshake.
  try {
    await bounded(connection.close(), 1000)
  } catch {
    // amqplib 0.10 exposes its transport on the connection for forced teardown.
    const transport = connection.connection as unknown as {
      stream?: { destroy: (error: Error) => void }
    }
    transport?.stream?.destroy(new Error('RabbitMQ close timeout'))
  }
}

type BrokerSession = {
  connection: ChannelModel
  channel: ConfirmChannel
  usable: boolean
}

type Connector = (
  config: Options.Connect,
  options: { timeout: number; keepAlive: boolean }
) => Promise<ChannelModel>

export class RabbitMqPublisher implements UserEventPublisher {
  private readonly config: Options.Connect
  private readonly connect: Connector
  private readonly timeoutMs: number
  private session?: BrokerSession
  private busy = false

  constructor(
    config: Options.Connect,
    connect: Connector = amqp.connect,
    timeoutMs = defaultTimeoutMs
  ) {
    this.config = config
    this.connect = connect
    this.timeoutMs = timeoutMs
  }

  private async getSession(signal: AbortSignal): Promise<BrokerSession> {
    if (this.session?.usable) return this.session
    await this.close()

    const connecting = this.connect(this.config, { timeout: this.timeoutMs, keepAlive: true })
    let connection: ChannelModel
    try {
      connection = await bounded(connecting, this.timeoutMs, signal)
    } catch (error) {
      // If cancellation wins the race, retire a connection that arrives later.
      void connecting
        .then(async (late) => {
          late.on('error', () => {})
          await closeConnection(late)
        })
        .catch(() => {})
      throw error
    }

    let usable = true
    let session: BrokerSession | undefined
    const invalidate = () => {
      usable = false
      if (session) session.usable = false
    }
    connection.on('error', invalidate)
    connection.on('close', invalidate)

    try {
      const channel = await bounded(connection.createConfirmChannel(), this.timeoutMs, signal)
      channel.on('error', invalidate)
      channel.on('close', invalidate)
      if (!usable) throw new Error('RabbitMQ session closed during setup')

      session = { connection, channel, usable: true }
      this.session = session
      return session
    } catch (error) {
      await closeConnection(connection)
      throw error
    }
  }

  async publish(event: UserOutboxEvent, signal: AbortSignal): Promise<void> {
    // A single in-flight message owns the basic.return listener on this channel.
    if (this.busy) throw new Error('Concurrent publish is not supported')
    this.busy = true

    try {
      signal.throwIfAborted()
      const session = await this.getSession(signal)

      await this.publishConfirmed(session.channel, event, signal)
    } catch {
      // Do not reuse uncertain sessions, where late confirms may still arrive.
      await this.close()
      throw new Error('RabbitMQ publication failed')
    } finally {
      this.busy = false
    }
  }

  private publishConfirmed(
    channel: ConfirmChannel,
    event: UserOutboxEvent,
    signal: AbortSignal
  ): Promise<void> {
    // Recheck after connection setup. A message's TTL is relative to enqueue time;
    // the future consumer also needs to check the absolute payload expiry before delivery.
    const remainingMs = event.expiresAt ? event.expiresAt.getTime() - Date.now() : null
    if (remainingMs !== null && remainingMs <= 0) throw new Error('Outbox event expired')

    const body = Buffer.from(
      JSON.stringify({
        event_id: event.id,
        event_type: event.eventType,
        occurred_at: event.occurredAt.toISOString(),
        payload: event.payload
      })
    )

    return new Promise((resolve, reject) => {
      let settled = false
      const timer = setTimeout(
        () => finish(new Error('RabbitMQ confirm timed out')),
        this.timeoutMs
      )
      const aborted = () => finish(new Error('RabbitMQ publish cancelled'))
      const onClose = () => finish(new Error('RabbitMQ channel closed'))
      const onError = () => finish(new Error('RabbitMQ channel failed'))
      const onReturn = (_message: Message) => finish(new Error('RabbitMQ message was unroutable'))
      const finish = (error?: Error) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        signal.removeEventListener('abort', aborted)
        channel.removeListener('close', onClose)
        channel.removeListener('error', onError)
        channel.removeListener('return', onReturn)
        if (error) reject(error)
        else resolve()
      }

      signal.addEventListener('abort', aborted, { once: true })
      channel.once('close', onClose)
      channel.once('error', onError)
      channel.once('return', onReturn)

      if (signal.aborted) return aborted()

      try {
        // RabbitMQ emits basic.return before confirming an unroutable mandatory message.
        // False from publish means backpressure, not failure; the confirm decides success.
        channel.publish(
          exchange,
          event.eventType,
          body,
          {
            mandatory: true,
            persistent: true,
            messageId: event.id,
            type: event.eventType,
            contentType: 'application/json',
            timestamp: Math.floor(event.occurredAt.getTime() / 1000),
            ...(remainingMs !== null ? { expiration: String(remainingMs) } : {})
          },
          (error) => finish(error ? new Error('RabbitMQ did not confirm message') : undefined)
        )
      } catch {
        finish(new Error('RabbitMQ send failed'))
      }
    })
  }

  async close(): Promise<void> {
    const session = this.session
    this.session = undefined
    if (session) await closeConnection(session.connection)
  }
}
