import assert from 'node:assert/strict'
import test from 'node:test'
import { Pool } from 'pg'
import { databaseConfig, openDatabase } from '../src/adapters/out/postgres.ts'

const env = {
  PGHOST: 'postgres',
  PGPORT: '5432',
  PGDATABASE: 'test',
  PGUSER: 'app',
  PGPASSWORD: 'fake'
}

test('rejects incomplete configuration and invalid ports', () => {
  for (const key of Object.keys(env)) {
    assert.throws(() => databaseConfig({ ...env, [key]: '' }), new RegExp(key))
  }
  for (const PGPORT of ['0', '65536', 'abc', '1.5']) {
    assert.throws(() => databaseConfig({ ...env, PGPORT }), /PGPORT/)
  }
})

test('returns a bounded pool after a successful probe', async (t) => {
  const config = databaseConfig(env)
  const pool = new Pool(config)
  const query = t.mock.method(pool, 'query', async () => ({ rows: [] }))
  assert.equal(await openDatabase(config, () => pool), pool)
  assert.equal(query.mock.callCount(), 1)
  assert.equal(pool.options.max, 10)
  await pool.end()
})

test('closes the pool and hides driver details on failure', async (t) => {
  const pool = new Pool()
  t.mock.method(pool, 'query', async () => {
    throw new Error('sensitive details')
  })
  const end = t.mock.method(pool, 'end')
  await assert.rejects(
    openDatabase(databaseConfig(env), () => pool),
    { message: 'PostgreSQL startup check failed' }
  )
  assert.equal(end.mock.callCount(), 1)
})
