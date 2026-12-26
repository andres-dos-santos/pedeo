// CI only. Uses the disposable Compose database and the production HTTP server.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'

const key = randomUUID()
const ordersUrl = process.env.ORDERS_TEST_URL ?? 'http://127.0.0.1:8080/orders'
const order = {
  restaurant_id: randomUUID(),
  customer_name: 'Ana',
  items: [{ name: 'Café', quantity: 2, unit_price_cents: 350 }]
}

function sql(statement) {
  return execFileSync(
    'docker',
    [
      'compose',
      'exec',
      '-T',
      'postgres',
      'psql',
      '-X',
      '-U',
      'postgres',
      '-d',
      'pedeo_orders',
      '-qAt',
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      statement
    ],
    { encoding: 'utf8' }
  ).trim()
}

async function post(body) {
  const response = await fetch(ordersUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000)
  })
  return { code: response.status, body: await response.json() }
}

function outbox(orderId) {
  return JSON.parse(sql(`
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', e.id,
      'event_type', e.event_type,
      'payload', e.payload,
      'created_with_order', e.occurred_at = o.created_at,
      'pending', e.published_at IS NULL
    )), '[]'::jsonb)
    FROM public.order_outbox e JOIN public.orders o ON o.id = e.order_id
    WHERE e.order_id = '${orderId}'
  `))
}

const results = await Promise.all(Array.from({ length: 20 }, () => post(order)))
assert.equal(results.filter((r) => r.code === 201).length, 1)
assert.equal(results.filter((r) => r.code === 200).length, 19)
const receipt = results[0].body.data
assert.equal(receipt.total_cents, 700)
assert.equal(receipt.status, 'received')
for (const r of results) assert.deepEqual(r.body, { data: receipt, metadata: {}, error: null })

const filter = `restaurant_id = '${order.restaurant_id}' AND idempotency_key = '${key}'`
assert.equal(sql(`SELECT count(*) FROM orders WHERE ${filter}`), '1')
assert.equal(sql(`SELECT id FROM orders WHERE ${filter}`), receipt.id)
const events = outbox(receipt.id)
assert.equal(events.length, 1)
assert.match(events[0].id, /^[a-f0-9-]{36}$/)
assert.notEqual(events[0].id, receipt.id)
assert.deepEqual(events[0], {
  id: events[0].id,
  event_type: 'order.created.v1',
  payload: {
    order_id: receipt.id,
    restaurant_id: order.restaurant_id,
    status: 'received',
    total_cents: 700
  },
  created_with_order: true,
  pending: true
})

sql(`UPDATE orders SET status = 'accepted' WHERE ${filter}`)
const timestamp = sql(`SELECT updated_at FROM orders WHERE ${filter}`)
assert.deepEqual(await post({ notes: null, ...order }), {
  code: 200,
  body: { data: { ...receipt, status: 'accepted' }, metadata: {}, error: null }
})
for (const changes of [
  { customer_name: 'Bob' },
  { customer_id: randomUUID() },
  { notes: 'No sugar' },
  { items: [{ ...order.items[0], name: 'Tea' }] }
]) {
  assert.deepEqual(await post({ ...order, ...changes }), {
    code: 409,
    body: {
      data: null,
      metadata: {},
      error: {
        code: 'idempotency_conflict',
        message: 'This key was already used for a different order.'
      }
    }
  })
}
assert.equal(sql(`SELECT updated_at FROM orders WHERE ${filter}`), timestamp)
assert.deepEqual(outbox(receipt.id), events)

const other = await post({ ...order, restaurant_id: randomUUID() })
assert.equal(other.code, 201)
assert.notEqual(other.body.data.id, receipt.id)
assert.equal(outbox(other.body.data.id).length, 1)

// An order from before the outbox migration remains replayable.
const legacyRestaurant = randomUUID()
const legacyId = sql(`
  INSERT INTO public.orders (restaurant_id, idempotency_key, customer_name, items, total_cents)
  SELECT '${legacyRestaurant}', idempotency_key, customer_name, items, total_cents
  FROM public.orders WHERE ${filter}
  RETURNING id
`)
assert.deepEqual(await post({ ...order, restaurant_id: legacyRestaurant }), {
  code: 200,
  body: { data: { ...receipt, id: legacyId }, metadata: {}, error: null }
})
assert.deepEqual(outbox(legacyId), [])

// Reject only this test's event after the order insert has succeeded.
const failingRestaurant = randomUUID()
const failingOrder = { ...order, restaurant_id: failingRestaurant }
sql(`ALTER TABLE public.order_outbox ADD CONSTRAINT reject_test_event
  CHECK (payload->>'restaurant_id' <> '${failingRestaurant}') NOT VALID`)
try {
  assert.deepEqual(await post(failingOrder), {
    code: 503,
    body: {
      data: null,
      metadata: {},
      error: {
        code: 'order_unavailable',
        message: 'Order unavailable. Retry with the same key and payload.'
      }
    }
  })
  assert.equal(sql(`SELECT count(*) FROM public.orders WHERE restaurant_id = '${failingRestaurant}'`), '0')
  assert.equal(sql(`SELECT count(*) FROM public.order_outbox WHERE payload->>'restaurant_id' = '${failingRestaurant}'`), '0')
} finally {
  sql('ALTER TABLE public.order_outbox DROP CONSTRAINT reject_test_event')
}

const retried = await post(failingOrder)
assert.equal(retried.code, 201)
assert.equal(outbox(retried.body.data.id).length, 1)
