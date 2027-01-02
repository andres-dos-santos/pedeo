import assert from 'node:assert/strict'
import test from 'node:test'
import { Pool } from 'pg'
import { PostgresGoogleUsers } from '../src/adapters/out/postgres-users.ts'

test('upserts a Google identity with parameters and returns the persisted user', async (t) => {
  const pool = new Pool()
  t.after(() => pool.end())
  const identity = {
    subject: 'google123',
    email: 'user@example.com',
    name: 'Example',
    imageUrl: 'https://example.com/avatar.jpg'
  }
  const user = { id: 'local-id', email: identity.email, name: identity.name }
  const query = t.mock.method(pool, 'query', async () => ({ rows: [user] }))
  const result = await new PostgresGoogleUsers(pool).findOrCreate(identity)
  assert.deepEqual(result, user)
  const [sql, params] = query.mock.calls[0].arguments
  assert.match(String(sql), /ON CONFLICT \(provider, provider_subject\)/)
  assert.deepEqual(params, [identity.subject, identity.email, identity.name, identity.imageUrl])
})

test('fails closed if the database returns no user', async (t) => {
  const pool = new Pool()
  t.after(() => pool.end())
  t.mock.method(pool, 'query', async () => ({ rows: [] }))
  await assert.rejects(
    new PostgresGoogleUsers(pool).findOrCreate({
      subject: 'google123',
      email: 'user@example.com',
      name: null,
      imageUrl: null
    }),
    /no rows/
  )
})
