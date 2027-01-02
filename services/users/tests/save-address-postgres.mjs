import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { buildApp } from '../src/adapters/in/http.ts'
import { PedeoAccessTokenIssuer } from '../src/adapters/out/access-token.ts'
import { PostgresAddresses } from '../src/adapters/out/postgres-addresses.ts'
import { SaveAddress } from '../src/application/save-address.ts'

const pool = new Pool()
const connection = await pool.connect()
const tokens = new PedeoAccessTokenIssuer('address-integration-test-only-secret')
const save = new SaveAddress(tokens, new PostgresAddresses(connection))
const app = await buildApp(undefined, false, undefined, undefined, undefined, undefined, save)

try {
  await connection.query('BEGIN')
  const emails = [0, 1].map(() => `address-${randomUUID()}@example.invalid`)
  const { rows: users } = await connection.query(
    `INSERT INTO public.users (provider, provider_subject, email)
     SELECT 'email', email, email FROM unnest($1::text[]) AS email RETURNING id`, [emails])
  const [owner, other] = await Promise.all(users.map(user => tokens.issue(user.id)))
  const payload = { street: 'Rua A', streetNumber: '12A', neighborhood: 'Centro', city: 'São Paulo', state: 'SP', postalCode: '01001-000' }
  const id = randomUUID()
  const put = (accessToken, addressId, body) => app.inject({
    method: 'PUT', url: `/addresses/${addressId}`, headers: { authorization: `Bearer ${accessToken}` }, payload: body
  })
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await put(owner.accessToken, id, payload)
    assert.equal(result.statusCode, 200, result.body)
    assert.deepEqual(result.json(), { data: { id }, metadata: {}, error: null })
  }
  assert.equal((await put(other.accessToken, id, { ...payload, street: 'Outra rua' })).statusCode, 409)
  assert.equal((await put(owner.accessToken, id, { ...payload, addressComplement: 'Apto 2' })).statusCode, 200)
  assert.equal((await put(owner.accessToken, randomUUID(), { ...payload, streetNumber: '45' })).statusCode, 200)
  const { rows } = await connection.query(
    `SELECT street, street_number, address_complement, neighborhood, city, state, postal_code
     FROM public.addresses WHERE user_id=$1 ORDER BY street_number`, [users[0].id])
  const expected = { street: 'Rua A', neighborhood: 'Centro', city: 'São Paulo', state: 'SP', postal_code: '01001000' }
  assert.deepEqual(rows, [
    { ...expected, street_number: '12A', address_complement: 'Apto 2' },
    { ...expected, street_number: '45', address_complement: null }
  ])
  console.log('Address HTTP-to-PostgreSQL persistence, retry and ownership checks passed.')
} finally {
  try {
    await connection.query('ROLLBACK')
  } finally {
    connection.release()
    await app.close()
    await pool.end()
  }
}
