import assert from 'node:assert/strict'
import test from 'node:test'
import type { Pool } from 'pg'
import { PostgresOtpChallenges } from '../src/adapters/out/postgres-otp-challenges.ts'
import type { OtpRequestedEvent } from '../src/application/request-otp.ts'
import type { OtpChallenge } from '../src/domain/otp-challenge.ts'

const challenge: OtpChallenge = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'user@example.com',
  codeHash: 'a'.repeat(64),
  createdAt: new Date('2026-12-31T12:00:00.000Z'),
  expiresAt: new Date('2026-12-31T12:05:00.000Z'),
  attempts: 0,
  usedAt: null
}
const event: OtpRequestedEvent = {
  type: 'otp.requested.v2',
  payload: {
    challenge_id: challenge.id,
    email: challenge.email,
    expires_at: challenge.expiresAt.toISOString(),
    delivery: { algorithm: 'A256GCM', iv: 'iv', ciphertext: 'encrypted', tag: 'tag' }
  }
}

function setup(fail?: string, failRollback = false) {
  const statements: { sql: string; params?: unknown[] }[] = []
  const releases: boolean[] = []
  const pool = {
    connect: async () => ({
      query: async (sql: string, params?: unknown[]) => {
        statements.push({ sql, params })
        if (fail && sql.includes(fail)) throw new Error('database failure')
        if (failRollback && sql === 'ROLLBACK') throw new Error('rollback failure')
        return { rows: [] }
      },
      release: (destroy: boolean) => releases.push(destroy)
    })
  } as unknown as Pick<Pool, 'connect'>

  return { store: new PostgresOtpChallenges(pool), statements, releases }
}

test('persists challenge and outbox event in a single transaction with parameterized SQL', async () => {
  const { store, statements, releases } = setup()
  await store.createWithEvent(challenge, event)
  assert.equal(statements[0].sql, 'BEGIN')
  assert.match(statements[1].sql, /INSERT INTO public\.otp_challenges/)
  assert.deepEqual(statements[1].params, [
    challenge.id,
    challenge.email,
    challenge.codeHash,
    challenge.createdAt,
    challenge.expiresAt
  ])
  assert.match(statements[2].sql, /INSERT INTO public\.user_outbox/)
  assert.deepEqual(statements[2].params, [
    event.type,
    JSON.stringify(event.payload),
    challenge.createdAt,
    challenge.expiresAt
  ])
  assert.equal(statements[3].sql, 'COMMIT')
  assert.deepEqual(releases, [false])
})

test('rolls back if either insertion or commit fails', async () => {
  for (const fail of [
    'INSERT INTO public.otp_challenges',
    'INSERT INTO public.user_outbox',
    'COMMIT'
  ]) {
    const { store, statements, releases } = setup(fail)
    await assert.rejects(store.createWithEvent(challenge, event), /database failure/)
    assert.equal(statements.at(-1)?.sql, 'ROLLBACK')
    if (fail.includes('otp_challenges'))
      assert.equal(
        statements.some((query) => query.sql.includes('user_outbox')),
        false
      )
    assert.deepEqual(releases, [false])
  }
})

test('discards a database connection when rollback fails', async () => {
  const { store, releases } = setup('INSERT INTO public.user_outbox', true)
  await assert.rejects(store.createWithEvent(challenge, event), /database failure/)
  assert.deepEqual(releases, [true])
})
