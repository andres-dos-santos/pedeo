import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import SwaggerParser from '@apidevtools/swagger-parser'
import { buildApp } from '../src/adapters/in/http.ts'
import { Stores } from '../src/application/stores.ts'
import type { ProductGroup } from '../src/domain/menu.ts'
import type { Store } from '../src/domain/store.ts'

const owner = randomUUID()
const headers = { authorization: 'Bearer session' }
const payload = {
  name: 'Loja',
  address: {
    street: 'Rua A',
    streetNumber: '10',
    addressComplement: ' Sala 1 ',
    neighborhood: 'Centro',
    city: 'São Paulo',
    state: 'sp',
    postalCode: '01001-000'
  },
  deliveryFeeCents: 0
}
const normalized = {
  ...payload,
  address: { ...payload.address, addressComplement: 'Sala 1', state: 'SP', postalCode: '01001000' }
}

function fixture() {
  const records = new Map<string, Store>()
  const groups = new Map<string, ProductGroup>()
  const stores = new Stores({
    async create(creatorId, details) {
      assert.equal(creatorId, owner)
      const store = { id: randomUUID(), ...details }
      records.set(store.id, store)
      return store
    },
    async findById(id) {
      return records.get(id) ?? null
    },
    async list() {
      return Array.from(records.values())
    },
    async createGroup(ownerId, storeId, details) {
      if (ownerId !== owner || !records.has(storeId)) return null
      const group = { id: randomUUID(), storeId, ...details }
      groups.set(group.id, group)
      return group
    },
    async createProduct(ownerId, storeId, groupId, details) {
      if (ownerId !== owner || groups.get(groupId)?.storeId !== storeId) return null
      return { id: randomUUID(), groupId, ...details }
    }
  })
  return { stores, records }
}
const verify = async (token: string) => (token === 'session' ? owner : null)
const invalid = {
  data: null,
  metadata: {},
  error: { code: 'invalid_request', message: 'Invalid request.' }
}

test('POST requires an authenticated creator and GET publicly returns the created store', async (t) => {
  const { stores, records } = fixture()
  const app = await buildApp(stores, verify)
  t.after(() => app.close())

  for (const authorization of ['', 'Bearer expired']) {
    const result = await app.inject({
      method: 'POST',
      url: '/stores',
      headers: { authorization },
      payload
    })
    assert.equal(result.statusCode, 401)
    assert.deepEqual(result.json(), {
      data: null,
      metadata: {},
      error: { code: 'invalid_session', message: 'Invalid or expired session.' }
    })
  }
  assert.equal(records.size, 0)

  const empty = await app.inject('/stores')
  assert.equal(empty.statusCode, 200)
  assert.deepEqual(empty.json(), { data: [], metadata: {}, error: null })

  const created = await app.inject({ method: 'POST', url: '/stores', headers, payload })
  assert.equal(created.statusCode, 201, created.body)
  const { id } = created.json().data
  assert.deepEqual(created.json(), { data: { id, ...normalized }, metadata: {}, error: null })
  assert.equal(created.headers.location, `/stores/${id}`)
  const found = await app.inject(`/stores/${id}`)
  assert.equal(found.statusCode, 200)
  assert.deepEqual(found.json(), created.json())
  const listed = await app.inject('/stores')
  assert.equal(listed.statusCode, 200)
  assert.deepEqual(listed.json(), { data: [created.json().data], metadata: {}, error: null })
})

test('creates a group and a product with the store owner session', async (t) => {
  const { stores } = fixture()
  const app = await buildApp(stores, verify)
  t.after(() => app.close())

  const store = await stores.create(owner, payload)
  const groupUrl = `/stores/${store.id}/groups`
  const groupInput = { name: ' Bebidas ', position: 1 }
  const productInput = { name: ' Café ', priceCents: 350 }
  const created = await app.inject({ method: 'POST', url: groupUrl, headers, payload: groupInput })
  assert.equal(created.statusCode, 201, created.body)
  const groupId = created.json().data.id
  assert.deepEqual(created.json(), {
    data: { id: groupId, storeId: store.id, name: 'Bebidas', position: 1 },
    metadata: {},
    error: null
  })

  const productUrl = `${groupUrl}/${groupId}/products`
  const result = await app.inject({
    method: 'POST',
    url: productUrl,
    headers,
    payload: productInput
  })
  assert.equal(result.statusCode, 201, result.body)
  assert.deepEqual(result.json(), {
    data: { id: result.json().data.id, groupId, name: 'Café', priceCents: 350, description: '' },
    metadata: {},
    error: null
  })
  for (const [url, body] of [
    [groupUrl, groupInput],
    [productUrl, productInput]
  ] as const) {
    const denied = await app.inject({ method: 'POST', url, payload: body })
    assert.equal(denied.statusCode, 401)
    const missing = await app.inject({
      method: 'POST',
      url: url.replace(store.id, randomUUID()),
      headers,
      payload: body
    })
    assert.equal(missing.statusCode, 404)
  }
  for (const [url, body] of [
    [groupUrl, { ...groupInput, position: 0 }],
    [productUrl, { ...productInput, priceCents: -1 }],
    [productUrl, { ...productInput, priceCents: 3.5 }]
  ] as const) {
    const rejected = await app.inject({ method: 'POST', url, headers, payload: body })
    assert.equal(rejected.statusCode, 400)
    assert.deepEqual(rejected.json(), invalid)
  }
})

test('rejects malformed requests and distinguishes invalid and missing IDs', async (t) => {
  const { stores, records } = fixture()
  const app = await buildApp(stores, verify)
  t.after(() => app.close())

  for (const body of [
    { name: 'Loja' },
    { ...payload, address: {} },
    { ...payload, address: null },
    { ...payload, deliveryFeeCents: -1 },
    { ...payload, deliveryFeeCents: '0' },
    { ...payload, createdBy: owner }
  ]) {
    const result = await app.inject({ method: 'POST', url: '/stores', headers, payload: body })
    assert.equal(result.statusCode, 400)
    assert.deepEqual(result.json(), invalid)
  }
  assert.equal(records.size, 0)

  const badId = await app.inject('/stores/abc')
  assert.equal(badId.statusCode, 400)
  assert.deepEqual(badId.json(), invalid)
  const missing = await app.inject(`/stores/${randomUUID()}`)
  assert.equal(missing.statusCode, 404)
  assert.deepEqual(missing.json(), {
    data: null,
    metadata: {},
    error: { code: 'store_not_found', message: 'Store not found.' }
  })
})

test('repository failures use the error envelope and missing authentication configuration fails closed', async (t) => {
  const fail = async () => {
    throw new Error('database unavailable')
  }
  const stores = new Stores({
    create: fail,
    findById: fail,
    list: fail,
    createGroup: fail,
    createProduct: fail
  })
  const app = await buildApp(stores, verify)
  const noAuth = await buildApp(stores)
  t.after(() => Promise.all([app.close(), noAuth.close()]))
  const post = { method: 'POST' as const, url: '/stores', headers, payload }
  for (const result of [await app.inject(post), await app.inject(`/stores/${randomUUID()}`)]) {
    assert.equal(result.statusCode, 500)
    assert.deepEqual(result.json(), {
      data: null,
      metadata: {},
      error: { code: 'internal_error', message: 'Internal server error.' }
    })
  }
  assert.equal((await noAuth.inject(post)).statusCode, 503)
})

test('advertises working store examples, access rules and Swagger UI only in development', async (t) => {
  const { stores } = fixture()
  const app = await buildApp(stores, verify, 'development')
  const production = await buildApp(stores, verify, 'production')
  t.after(() => Promise.all([app.close(), production.close()]))
  assert.equal((await production.inject('/docs/')).statusCode, 404)
  assert.equal((await production.inject('/openapi.json')).statusCode, 404)
  const spec = (await app.inject('/openapi.json')).json()
  assert.match((await app.inject('/docs/')).body, /swagger-ui/i)
  assert.deepEqual((await app.inject('/docs/json')).json(), spec)
  await SwaggerParser.validate(structuredClone(spec))
  assert.deepEqual(Object.keys(spec.paths).sort(), [
    '/health',
    '/stores',
    '/stores/{id}',
    '/stores/{storeId}/groups',
    '/stores/{storeId}/groups/{groupId}/products'
  ])
  assert.deepEqual(spec.paths['/stores'].post.security, [{ bearerAuth: [] }])
  assert.deepEqual(spec.paths['/stores/{id}'].get.security, [])
  const health = await app.inject('/health')
  assert.deepEqual(health.json(), {
    data: { service: 'store', status: 'ok' },
    metadata: {},
    error: null
  })
  const media = 'application/json'
  const post = spec.paths['/stores'].post
  const body = post.requestBody.content[media].example
  const created = await app.inject({ method: 'POST', url: '/stores', headers, payload: body })
  assert.equal(created.statusCode, 201, created.body)
  const expected = post.responses['201'].content[media].schema.example
  expected.data.id = created.json().data.id
  assert.deepEqual(created.json(), expected)
})
