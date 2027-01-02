import assert from 'node:assert/strict'
import test from 'node:test'
import { buildApp } from '../src/adapters/in/http.ts'
import { AddressConflict, SaveAddress } from '../src/application/save-address.ts'
import { InvalidSession } from '../src/application/session.ts'
import { type Address, InvalidAddress } from '../src/domain/address.ts'

const id = '11111111-1111-4111-8111-111111111111'
const userId = '22222222-2222-4222-8222-222222222222'
const input: Address = {
  street: ' Rua A ',
  streetNumber: '12A',
  neighborhood: ' Centro ',
  city: 'São Paulo',
  state: 'sp',
  postalCode: '01001-000'
}

test('saves a normalized address for the bearer subject and rejects invalid inputs before writing', async () => {
  const writes: { owner: string; id: string; address: Address }[] = []
  const save = new SaveAddress(
    { verify: async (token) => (token === 'valid' ? userId : null) },
    {
      async save(owner, id, address) {
        writes.push({ owner, id, address })
      }
    }
  )

  await assert.rejects(save.execute('expired', id, input), InvalidSession)
  for (const invalid of [
    { street: '  ' },
    { streetNumber: '' },
    { neighborhood: '\t' },
    { city: '' },
    { state: '123' },
    { postalCode: '01-001-000' }
  ]) {
    await assert.rejects(save.execute('valid', id, { ...input, ...invalid }), InvalidAddress)
  }
  assert.deepEqual(writes, [])

  assert.deepEqual(await save.execute('valid', id, input), { id })
  assert.deepEqual(writes, [
    {
      owner: userId,
      id,
      address: {
        street: 'Rua A',
        streetNumber: '12A',
        neighborhood: 'Centro',
        city: 'São Paulo',
        state: 'SP',
        postalCode: '01001000',
        addressComplement: null
      }
    }
  ])
})

test('address HTTP contract uses the session owner and returns envelopes for rejected writes', async (t) => {
  const writes: string[] = []
  let storeError: Error | undefined
  const save = new SaveAddress(
    { verify: async (token) => (token === 'valid' ? userId : null) },
    {
      async save(owner) {
        if (storeError) throw storeError
        writes.push(owner)
      }
    }
  )
  const app = await buildApp('development', false, undefined, undefined, undefined, undefined, save)
  t.after(() => app.close())
  const put = (payload: object, authorization = 'Bearer valid', addressId = id) =>
    app.inject({
      method: 'PUT',
      url: `/addresses/${addressId}`,
      headers: { authorization },
      payload
    })

  const spec = (await app.inject('/openapi.json')).json()
  assert.deepEqual(spec.paths['/addresses/{id}'].put.security, [{ bearerAuth: [] }])
  const ok = await put({ ...input, userId: 'untrusted-owner' })
  assert.equal(ok.statusCode, 200)
  assert.deepEqual(ok.json(), { data: { id }, metadata: {}, error: null })

  for (const [response, status, code] of [
    [await put(input, ''), 401, 'invalid_session'],
    [await put(input, 'Bearer expired'), 401, 'invalid_session'],
    [await put(input, 'Bearer valid', 'not-a-uuid'), 400, 'invalid_request'],
    [await put({ ...input, street: '  ' }), 400, 'invalid_request'],
    [await put({ ...input, neighborhood: undefined }), 400, 'invalid_request']
  ] as const) {
    assert.equal(response.statusCode, status)
    assert.deepEqual(response.json(), {
      data: null,
      metadata: {},
      error: { code, message: status === 401 ? 'Invalid or expired session.' : 'Invalid request.' }
    })
  }

  for (const [cause, status, code, message] of [
    [new AddressConflict(), 409, 'address_conflict', 'Address ID unavailable.'],
    [new Error('storage failure'), 500, 'internal_error', 'Internal server error.']
  ] as const) {
    storeError = cause
    const response = await put(input)
    assert.equal(response.statusCode, status)
    assert.deepEqual(response.json(), { data: null, metadata: {}, error: { code, message } })
  }
  assert.deepEqual(writes, [userId])
})
