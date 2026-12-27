import { setTimeout as sleep } from 'node:timers/promises'
import amqp, { type ConfirmChannel, type ConsumeMessage, type Options } from 'amqplib'
import {
  type Enqueue,
  type NotificationJob,
  processOrder
} from '../../application/order-created.ts'

const queue = 'messages.order-created'
const eventType = 'order.created.v1'

export function decode(body: Buffer, messageId?: string): NotificationJob | null {
  try {
    const event = JSON.parse(body.toString('utf8'))
    const eventId = event.event_id
    const orderId = event.payload?.order_id
    const restaurantId = event.payload?.restaurant_id
    if (event.event_type !== eventType || (messageId !== undefined && messageId !== eventId))
      return null
    if (
      ![eventId, orderId, restaurantId].every(
        (id) =>
          typeof id === 'string' && id.trim().length > 0 && id.length <= 128 && !id.includes('\0')
      )
    )
      return null
    return { eventId, orderId, restaurantId }
  } catch {
    return null
  }
}

export async function handleDelivery(
  message: ConsumeMessage,
  enqueue: Enqueue,
  deadLetter: (reason: string) => Promise<void>,
  ack: () => void,
  signal: AbortSignal
) {
  const job = decode(message.content, message.properties.messageId)
  if (!job || message.fields.routingKey !== eventType) {
    await deadLetter('invalid-event')
  } else {
    const result = await processOrder(job, enqueue, (ms) => sleep(ms, undefined, { signal }))
    if (result === 'exhausted') await deadLetter('write-failed')
  }
  if (!signal.aborted) ack()
}

// With prefetch 1 only this delivery can have a pending return.
async function forward(channel: ConfirmChannel, message: ConsumeMessage, reason: string) {
  let returned = false
  const onReturn = () => {
    returned = true
  }
  channel.on('return', onReturn)
  const timeout = AbortSignal.timeout(5000)
  try {
    await new Promise<void>((resolve, reject) => {
      timeout.addEventListener('abort', () => reject(new Error('DLQ confirm timed out')), {
        once: true
      })
      channel.sendToQueue(
        `${queue}.dlq`,
        message.content,
        {
          mandatory: true,
          persistent: true,
          contentType: 'application/json',
          messageId: message.properties.messageId,
          headers: { 'x-failure': reason }
        },
        (error: unknown) => {
          if (error || returned) reject(new Error('DLQ publication failed'))
          else resolve()
        }
      )
    })
  } finally {
    channel.off('return', onReturn)
  }
}

async function consume(options: Options.Connect, enqueue: Enqueue, shutdown: AbortSignal) {
  const connection = await amqp.connect(options, { timeout: 5000 })
  const lost = new AbortController()
  const stop = () => lost.abort()
  const signal = AbortSignal.any([shutdown, lost.signal])
  connection.on('error', stop).on('close', stop)
  try {
    const channel = await connection.createConfirmChannel()
    channel.on('error', stop).on('close', stop)
    await channel.prefetch(1)
    await channel.consume(
      queue,
      (message) => {
        if (!message) {
          stop()
          return
        }
        if (signal.aborted) return
        void handleDelivery(
          message,
          enqueue,
          (reason) => forward(channel, message, reason),
          () => channel.ack(message),
          signal
        ).catch(stop)
      },
      { noAck: false }
    )
    if (!signal.aborted)
      await new Promise<void>((resolve) =>
        signal.addEventListener('abort', () => resolve(), { once: true })
      )
  } finally {
    // Closing requeues any unacknowledged delivery, including a failed DLQ transfer.
    await connection.close().catch(() => {})
  }
}

export async function runConsumer(options: Options.Connect, enqueue: Enqueue, signal: AbortSignal) {
  while (!signal.aborted) {
    try {
      await consume(options, enqueue, signal)
    } catch {
      // Setup can fail while RabbitMQ or the queue is unavailable.
    }
    if (signal.aborted) return
    console.warn('Orders consumer disconnected. Retrying in one second.')
    await sleep(1000, undefined, { signal }).catch(() => {})
  }
}
