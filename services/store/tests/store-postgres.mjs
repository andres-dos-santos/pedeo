import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { SignJWT } from 'jose'
import { Pool } from 'pg'
import { buildApp } from '../src/adapters/in/http.ts'
import { PostgresStores } from '../src/adapters/out/postgres-stores.ts'
import { sessionVerifier } from '../src/adapters/out/session.ts'
import { Stores } from '../src/application/stores.ts'

const pool = new Pool()
const connection = await pool.connect()
const repository = new PostgresStores(connection)
const owner = randomUUID()
const testSecret = 'store-integration-test-only-session-key'
const token = await new SignJWT({})
  .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
  .setSubject(owner)
  .setIssuer('pedeo-users')
  .setAudience('pedeo-api')
  .setIssuedAt()
  .setExpirationTime('5m')
  .sign(new TextEncoder().encode(testSecret))
const app = await buildApp(new Stores(repository), sessionVerifier(testSecret))
const address = {
  street: 'Rua A',
  streetNumber: '12A',
  neighborhood: 'Centro',
  city: 'São Paulo',
  state: 'sp',
  postalCode: '01001-000'
}

try {
  await connection.query('BEGIN')
  const storeIds = []
  for (const fee of [undefined, 0, 1500]) {
    const result = await app.inject({
      method: 'POST',
      url: '/stores',
      headers: { authorization: `Bearer ${token}` },
      payload: { name: 'Loja de teste', address, deliveryFeeCents: fee }
    })
    assert.equal(result.statusCode, 201, result.body)
    const { id } = result.json().data
    storeIds.push(id)
    assert.deepEqual(result.json(), {
      data: {
        id,
        name: 'Loja de teste',
        address: { ...address, state: 'SP', postalCode: '01001000', addressComplement: null },
        deliveryFeeCents: fee ?? null
      },
      metadata: {},
      error: null
    })
    const found = await app.inject(result.headers.location)
    assert.equal(found.statusCode, 200)
    assert.deepEqual(found.json(), result.json())
    const saved = await connection.query(
      'SELECT created_by, postal_code FROM public.stores WHERE id=$1',
      [id]
    )
    assert.deepEqual(saved.rows, [{ created_by: owner, postal_code: '01001000' }])
    const fees = await connection.query(
      'SELECT fee_cents FROM public.store_delivery_fees WHERE store_id=$1',
      [id]
    )
    assert.deepEqual(fees.rows, fee === undefined ? [] : [{ fee_cents: fee }])
  }
  const [storeId, secondStoreId] = storeIds
  const groupInput = { name: 'Bebidas', position: 1 }
  const productInput = { name: 'Água', description: 'Sem gás', priceCents: 0 }
  const otherOwner = randomUUID()
  const group = await repository.createGroup(owner, storeId, groupInput)
  assert.ok(group)
  assert.equal(await repository.createGroup(otherOwner, storeId, groupInput), null)
  assert.equal(await repository.createProduct(otherOwner, storeId, group.id, productInput), null)
  assert.equal(await repository.createProduct(owner, secondStoreId, group.id, productInput), null)

  const product = await repository.createProduct(owner, storeId, group.id, productInput)
  assert.ok(product)
  const savedProducts = await connection.query(
    'SELECT id, group_id AS "groupId", name, description, price_cents AS "priceCents" FROM public.products WHERE group_id = $1',
    [group.id]
  )
  assert.deepEqual(savedProducts.rows, [{ id: product.id, groupId: group.id, ...productInput }])
  console.log('Store and menu persistence and ownership checks passed with PostgreSQL.')
} finally {
  try {
    await connection.query('ROLLBACK')
  } finally {
    connection.release()
    await app.close()
    await pool.end()
  }
}
