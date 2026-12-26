// CI only. Uses the disposable Compose database and the production HTTP server.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'

const key = randomUUID()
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
      '-At',
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      statement
    ],
    { encoding: 'utf8' }
  ).trim()
}

async function post(body) {
  const response = await fetch('http://127.0.0.1:8080/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000)
  })
  return { code: response.status, body: await response.json() }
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
const other = await post({ ...order, restaurant_id: randomUUID() })
assert.equal(other.code, 201)
assert.notEqual(other.body.data.id, receipt.id)
