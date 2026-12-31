import { setTimeout as sleep } from 'node:timers/promises'
import amqp, {
  type ChannelModel,
  type ConfirmChannel,
  type ConsumeMessage,
  type Options
} from 'amqplib'
import { type EnqueueOtpEmail, processOtpRequest } from '../../application/otp-requested.ts'
import type { OtpEmailJob } from '../../domain/otp-email-job.ts'

const queue = 'messages.otp-requested.v2'
const eventType = 'otp.requested.v2'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

function eventId(value: unknown): string | null {
  return typeof value === 'string' && value.length === 36 && uuid.test(value) ? value : null
}

function record(value: unknown, keys: string[]): value is Record<string, unknown> {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  )
}

function date(value: unknown): Date | null {
  if (typeof value !== 'string') return null
  const parsed = new Date(value)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString() === value ? parsed : null
}

function emailAddress(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 254 || /\s/.test(value)) return false
  const parts = value.split('@')
  if (parts.length !== 2) return false
  const [local, domain] = parts
  const atom = /^[A-Za-z0-9!#$%&'*+\-/=?^_`{|}~]+$/
  const label = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/
  const labels = domain.split('.')
  return (
    local.length <= 64 &&
    local.split('.').every((part) => atom.test(part)) &&
    domain === domain.toLowerCase() &&
    labels.length >= 2 &&
    labels.every((part) => label.test(part))
  )
}

function base64(value: unknown, bytes: number): value is string {
  if (typeof value !== 'string' || value.length !== Math.ceil(bytes / 3) * 4) return false
  const decoded = Buffer.from(value, 'base64')
  return decoded.length === bytes && decoded.toString('base64') === value
}

export function decodeOtp(body: Buffer, messageId?: string): OtpEmailJob | null {
  if (body.length > 8192) return null
  try {
    const parsed: unknown = JSON.parse(body.toString('utf8'))
    if (!record(parsed, ['event_id', 'event_type', 'occurred_at', 'payload'])) return null
    const id = eventId(parsed.event_id)
    const occurredAt = date(parsed.occurred_at)
    if (!id || id !== messageId || parsed.event_type !== eventType || !occurredAt) return null

    const payload = parsed.payload
    if (!record(payload, ['challenge_id', 'email', 'expires_at', 'delivery'])) return null
    const challengeId = eventId(payload.challenge_id)
    const expiresAt = date(payload.expires_at)
    if (
      !challengeId ||
      !emailAddress(payload.email) ||
      !expiresAt ||
      expiresAt.getTime() - occurredAt.getTime() !== 300000
    )
      return null

    // Only the exact encrypted delivery envelope is accepted; never stage plaintext codes.
    const delivery = payload.delivery
    if (
      !record(delivery, ['algorithm', 'iv', 'ciphertext', 'tag']) ||
      delivery.algorithm !== 'A256GCM' ||
      !base64(delivery.iv, 12) ||
      !base64(delivery.ciphertext, 6) ||
      !base64(delivery.tag, 16)
    )
      return null

    return {
      eventId: id,
      challengeId,
      occurredAt,
      expiresAt,
      email: payload.email,
      delivery: {
        algorithm: 'A256GCM',
        iv: delivery.iv,
        ciphertext: delivery.ciphertext,
        tag: delivery.tag
      }
    }
  } catch {
    return null
  }
}

type InvalidEvent = { eventId: string | null; reason: 'invalid-event' }
type DeliveryResult = 'saved' | 'ignored' | 'expired' | 'invalid' | 'cancelled'

export async function handleOtpDelivery(
  message: ConsumeMessage,
  enqueue: EnqueueOtpEmail,
  deadLetter: (invalid: InvalidEvent) => Promise<void>,
  ack: () => void,
  signal: AbortSignal,
  now = () => new Date(),
  wait: (ms: number) => Promise<void> = (ms) => sleep(ms, undefined, { signal })
): Promise<DeliveryResult> {
  if (signal.aborted) return 'cancelled'
  const job = decodeOtp(message.content, message.properties.messageId)
  if (
    !job ||
    message.fields.routingKey !== eventType ||
    message.properties.type !== eventType ||
    message.properties.contentType !== 'application/json'
  ) {
    // Invalid messages can contain arbitrary secrets; dead-letter metadata, not their bodies.
    await deadLetter({ eventId: eventId(message.properties.messageId), reason: 'invalid-event' })
    if (signal.aborted) return 'cancelled'
    ack()
    return 'invalid'
  }

  const result = await processOtpRequest(job, enqueue, wait, now)
  if (signal.aborted) return 'cancelled'
  if (result === 'exhausted') throw new Error('OTP job write failed; requeue delivery')

  ack()
  return result
}

function bounded<T>(operation: Promise<T>, signal: AbortSignal, ms = 5000): Promise<T> {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(ms)])
  return new Promise((resolve, reject) => {
    const stop = () => {
      deadline.removeEventListener('abort', stop)
      reject(new Error('RabbitMQ operation interrupted'))
    }
    deadline.addEventListener('abort', stop, { once: true })
    if (deadline.aborted) stop()

    operation.then(
      (value) => {
        deadline.removeEventListener('abort', stop)
        resolve(value)
      },
      () => {
        deadline.removeEventListener('abort', stop)
        reject(new Error('RabbitMQ operation failed'))
      }
    )
  })
}

async function closeConnection(connection: ChannelModel) {
  try {
    await bounded(connection.close(), new AbortController().signal, 1000)
  } catch {
    // Force transport teardown if the amqplib 0.10 close handshake stalls.
    const transport = connection.connection as unknown as {
      stream?: { destroy: (error: Error) => void }
    }
    transport?.stream?.destroy(new Error('RabbitMQ close timeout'))
  }
}

export async function forwardInvalid(
  channel: ConfirmChannel,
  invalid: InvalidEvent,
  signal: AbortSignal
) {
  let onReturn = () => {}
  const confirmation = new Promise<void>((resolve, reject) => {
    onReturn = () => reject(new Error('OTP invalid-event DLQ message returned'))
    channel.once('return', onReturn)
    try {
      channel.sendToQueue(
        `${queue}.dlq`,
        Buffer.from(
          JSON.stringify({
            event_id: invalid.eventId,
            event_type: eventType,
            reason: invalid.reason
          })
        ),
        {
          mandatory: true,
          persistent: true,
          contentType: 'application/json',
          messageId: invalid.eventId ?? undefined,
          type: 'otp.invalid-event'
        },
        (error) => (error ? reject(new Error('OTP DLQ publication rejected')) : resolve())
      )
    } catch {
      reject(new Error('OTP DLQ publication failed'))
    }
  })

  try {
    await bounded(confirmation, signal)
  } finally {
    channel.off('return', onReturn)
  }
}

async function consumeOtp(
  options: Options.Connect,
  enqueue: EnqueueOtpEmail,
  shutdown: AbortSignal
) {
  // The AMQP library's socket timeout bounds establishment of the connection.
  const connection = await amqp.connect(options, { timeout: 5000, keepAlive: true })
  const lost = new AbortController()
  const stop = () => lost.abort()
  const signal = AbortSignal.any([shutdown, lost.signal])
  connection.on('error', stop).on('close', stop)
  let active: Promise<void> | undefined

  try {
    const channel = await bounded(connection.createConfirmChannel(), signal)
    channel.on('error', stop).on('close', stop)
    await bounded(channel.prefetch(1), signal)
    await bounded(
      channel.consume(
        queue,
        (message) => {
          if (!message) {
            stop()
            return
          }
          if (signal.aborted) return
          active = handleOtpDelivery(
            message,
            enqueue,
            (invalid) => forwardInvalid(channel, invalid, signal),
            () => channel.ack(message),
            signal
          )
            .then((result) => {
              if (result === 'saved') console.info('OTP email job saved')
            })
            .catch(stop)
        },
        { noAck: false }
      ),
      signal
    )

    console.info('OTP consumer connected')
    if (!signal.aborted) {
      await new Promise<void>((resolve) =>
        signal.addEventListener('abort', () => resolve(), { once: true })
      )
    }
  } finally {
    // A failed persistence or invalid-event DLQ confirmation leaves the delivery unacked.
    // Closing the session requeues it. The in-flight database write can finish first.
    stop()
    await active
    await closeConnection(connection)
  }
}

export async function runOtpConsumer(
  options: Options.Connect,
  enqueue: EnqueueOtpEmail,
  signal: AbortSignal
) {
  while (!signal.aborted) {
    try {
      await consumeOtp(options, enqueue, signal)
    } catch {
      // No message bodies, encrypted payloads, or addresses in logs.
    }
    if (signal.aborted) return
    console.warn('OTP consumer disconnected. Retrying in one second.')
    await sleep(1000, undefined, { signal }).catch(() => {})
  }
}
