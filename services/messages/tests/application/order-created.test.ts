import assert from 'node:assert/strict'
import test from 'node:test'
import type { ConsumeMessage } from 'amqplib'
import { handleDelivery } from '../../src/adapters/in/orders.ts'
import { processOrder } from '../../src/application/order-created.ts'

const job = { eventId: 'evt', orderId: 'o', restaurantId: 'r' }
const message = {
  properties: { messageId: 'evt' },
  fields: { routingKey: 'order.created.v1' },
  content: Buffer.from(
    JSON.stringify({
      event_id: 'evt',
      event_type: 'order.created.v1',
      payload: { order_id: 'o', restaurant_id: 'r' }
    })
  )
} as ConsumeMessage

test('ack follows durable write', async () => {
  const actions: string[] = []
  await handleDelivery(
    message,
    async (value) => {
      assert.deepEqual(value, job)
      actions.push('write')
    },
    async () => assert.fail(),
    () => actions.push('ack'),
    new AbortController().signal
  )
  assert.deepEqual(actions, ['write', 'ack'])
})
test('bounded backoff for transient and exhausted failures', async () => {
  for (const failures of [2, 4]) {
    let attempts = 0
    const waits: number[] = []
    const result = await processOrder(
      job,
      async () => {
        if (attempts++ < failures) throw Error()
      },
      async (ms) => {
        waits.push(ms)
      }
    )
    assert.equal(result, failures === 2 ? 'saved' : 'exhausted')
    assert.deepEqual(waits, [1000, 2000, 4000].slice(0, failures))
    assert.equal(attempts, Math.min(failures + 1, 4))
  }
})
test('invalid JSON is acknowledged only after confirmed dead lettering', async () => {
  for (const confirmed of [true, false]) {
    let acknowledged = false
    const result = handleDelivery(
      { ...message, content: Buffer.from('{') },
      async () => assert.fail(),
      async (reason) => {
        assert.equal(reason, 'invalid-event')
        if (!confirmed) throw Error('unavailable')
      },
      () => {
        acknowledged = true
      },
      new AbortController().signal
    )
    if (confirmed) await result
    else await assert.rejects(result, /unavailable/)
    assert.equal(acknowledged, confirmed)
  }
})
