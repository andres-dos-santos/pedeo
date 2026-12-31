import assert from 'node:assert/strict'
import test from 'node:test'
import type { Pool } from 'pg'
import { PostgresRelayStore } from '../src/adapters/out/postgres-relay-store.ts'

const row = {
  id: 'event-id',
  event_type: 'otp.requested.v2',
  occurred_at: new Date('2026-12-31T12:00:00Z'),
  expires_at: new Date('2026-12-31T12:05:00Z'),
  payload: { email: 'user@example.com' }
}

function setup({
  hasRow = true,
  failRollback = false,
  failCommit = false,
  discardReason = null as string | null
} = {}) {
  const statements: { sql: string; params?: unknown[] }[] = []
  const releases: boolean[] = []
  const client = {
    query: async (sql: string, params?: unknown[]) => {
      statements.push({ sql, params })
      if (sql.includes('FOR UPDATE'))
        return { rows: hasRow ? [{ ...row, discard_reason: discardReason }] : [] }
      if (sql === 'ROLLBACK' && failRollback) throw new Error('rollback failed')
      if (sql === 'COMMIT' && failCommit) throw new Error('commit failed')
      return { rows: [] }
    },
    release: (destroy: boolean) => releases.push(destroy)
  }
  const pool = {
    query: async (sql: string, params?: unknown[]) => {
      statements.push({ sql, params })
      return { rows: [{ id: row.id }] }
    },
    connect: async () => client
  } as unknown as Pick<Pool, 'query' | 'connect'>
  return { store: new PostgresRelayStore(pool), statements, releases }
}

test('poll uses only the pending partial index predicate, ordered batch and parameterized limit', async () => {
  const { store, statements } = setup()
  assert.deepEqual(await store.pendingIds(10), [row.id])
  assert.match(
    statements[0].sql,
    /WHERE published_at IS NULL AND discarded_at IS NULL\s+ORDER BY occurred_at, id\s+LIMIT \$1/
  )
  assert.deepEqual(statements[0].params, [10])
})

test('locks and rechecks a pending row; commits published_at only after delivery resolves', async () => {
  const { store, statements, releases } = setup()
  let confirm: () => void = () => assert.fail('no pending confirmation')
  let entered: () => void = () => {}
  const started = new Promise<void>((resolve) => {
    entered = resolve
  })
  const delivery = store.withPending(row.id, async (event) => {
    assert.deepEqual(event, {
      id: row.id,
      eventType: row.event_type,
      occurredAt: row.occurred_at,
      expiresAt: row.expires_at,
      payload: row.payload
    })
    entered()
    await new Promise<void>((resolve) => {
      confirm = resolve
    })
  })
  await started

  assert.equal(statements[0].sql, 'BEGIN')
  assert.match(
    statements[1].sql,
    /WHERE id = \$1 AND published_at IS NULL AND discarded_at IS NULL\s+FOR UPDATE SKIP LOCKED/
  )
  assert.deepEqual(statements[1].params, [row.id])
  assert.equal(statements.length, 2)

  confirm()
  assert.equal(await delivery, 'published')
  assert.match(statements[2].sql, /SET published_at = clock_timestamp\(\)/)
  assert.deepEqual(statements[2].params, [row.id])
  assert.equal(statements[3].sql, 'COMMIT')
  assert.deepEqual(releases, [false])
})

test('skips an unavailable row without invoking the publisher', async () => {
  const { store, statements, releases } = setup({ hasRow: false })
  assert.equal(
    await store.withPending(row.id, async () => assert.fail('must not publish')),
    'skipped'
  )
  assert.equal(statements.length, 3)
  assert.equal(statements[2].sql, 'COMMIT')
  assert.deepEqual(releases, [false])
})

test('rolls back and never marks published when broker confirmation fails', async () => {
  const { store, statements, releases } = setup()
  await assert.rejects(
    store.withPending(row.id, async () => {
      throw new Error('not confirmed')
    }),
    /not confirmed/
  )
  assert.equal(statements.length, 3)
  assert.equal(statements[2].sql, 'ROLLBACK')
  assert.deepEqual(releases, [false])
})

test('failed commit is not reported as delivery success, preserving at-least-once retry semantics', async () => {
  const { store, statements, releases } = setup({ failCommit: true })
  await assert.rejects(
    store.withPending(row.id, async () => {}),
    /commit failed/
  )
  assert.equal(statements.at(-1)?.sql, 'ROLLBACK')
  assert.deepEqual(releases, [false])
})

test('discards database connection if transaction rollback fails', async () => {
  const { store, releases } = setup({ failRollback: true })
  await assert.rejects(
    store.withPending(row.id, async () => {
      throw new Error('publish failed')
    }),
    /publish failed/
  )
  assert.deepEqual(releases, [true])
})

test('discards expired or legacy OTP events without publishing or marking delivered', async () => {
  for (const discardReason of ['expired', 'legacy_otp_request']) {
    const { store, statements, releases } = setup({ discardReason })
    assert.equal(
      await store.withPending(row.id, async () => assert.fail('must not publish')),
      'discarded'
    )
    assert.match(statements[1].sql, /expires_at <= clock_timestamp\(\)/)
    assert.match(statements[2].sql, /SET discarded_at = clock_timestamp\(\), discard_reason = \$2/)
    assert.deepEqual(statements[2].params, [row.id, discardReason])
    assert.equal(statements[3].sql, 'COMMIT')
    assert.ok(!statements.some(({ sql }) => sql.includes('SET published_at')))
    assert.deepEqual(releases, [false])
  }
})
