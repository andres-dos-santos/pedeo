import assert from 'node:assert/strict'
import test from 'node:test'
import { runOutboxWorker } from '../src/adapters/in/outbox-worker.ts'
import { RelayUserOutbox, type UserOutboxEvent } from '../src/application/relay-user-outbox.ts'

function event(id: string): UserOutboxEvent {
  return {
    id,
    eventType: 'otp.requested.v2',
    occurredAt: new Date('2026-12-31T12:00:00Z'),
    expiresAt: new Date('2026-12-31T12:05:00Z'),
    payload: { email: 'user@example.com' }
  }
}

test('relays pending events in sequence and skips rows another worker holds or already published', async () => {
  const published: string[] = []
  const store = {
    pendingIds: async (limit: number) => {
      assert.equal(limit, 10)
      return ['first', 'locked', 'second']
    },
    withPending: async (id: string, send: (record: UserOutboxEvent) => Promise<void>) => {
      if (id === 'locked') return 'skipped' as const
      await send(event(id))
      return 'published' as const
    }
  }
  const relay = new RelayUserOutbox(store, {
    publish: async (record) => {
      published.push(record.id)
    }
  })

  assert.deepEqual(await relay.poll(10, new AbortController().signal), {
    published: ['first', 'second'],
    discarded: [],
    failedId: null
  })
  assert.deepEqual(published, ['first', 'second'])
})

test('retains failed events for next poll, stops the failing batch and retries with the same event ID', async () => {
  const pending = new Set(['first', 'second'])
  const attempted: string[] = []
  let fail = true
  const relay = new RelayUserOutbox(
    {
      pendingIds: async () => [...pending],
      withPending: async (id, send) => {
        if (!pending.has(id)) return 'skipped' as const
        await send(event(id))
        pending.delete(id)
        return 'published' as const
      }
    },
    {
      publish: async (record) => {
        attempted.push(record.id)
        if (fail) throw new Error('broker offline')
      }
    }
  )
  const signal = new AbortController().signal

  assert.deepEqual(await relay.poll(10, signal), {
    published: [],
    discarded: [],
    failedId: 'first'
  })
  assert.deepEqual([...pending], ['first', 'second'])

  fail = false
  assert.deepEqual(await relay.poll(10, signal), {
    published: ['first', 'second'],
    discarded: [],
    failedId: null
  })
  assert.deepEqual(attempted, ['first', 'first', 'second'])
  assert.equal(pending.size, 0)
})

test('cancellation stops the remaining batch', async () => {
  const shutdown = new AbortController()
  const attempted: string[] = []
  const relay = new RelayUserOutbox(
    {
      pendingIds: async () => ['first', 'second'],
      withPending: async (id, send) => {
        await send(event(id))
        return 'published' as const
      }
    },
    {
      publish: async (record) => {
        attempted.push(record.id)
        shutdown.abort()
      }
    }
  )

  assert.deepEqual(await relay.poll(10, shutdown.signal), {
    published: ['first'],
    discarded: [],
    failedId: null
  })
  assert.deepEqual(attempted, ['first'])
  await assert.rejects(relay.poll(10, shutdown.signal), { name: 'AbortError' })
})

test('worker starts a batch of ten and stops cleanly on shutdown', async () => {
  const shutdown = new AbortController()
  const logs: string[] = []
  let polls = 0

  await runOutboxWorker(
    {
      poll: async (limit, signal) => {
        polls++
        assert.equal(limit, 10)
        assert.equal(signal, shutdown.signal)
        shutdown.abort()
        return { published: ['event-id'], discarded: [], failedId: null }
      }
    },
    shutdown.signal,
    { info: (message) => logs.push(message), warn: (message) => logs.push(message) }
  )

  assert.equal(polls, 1)
  assert.ok(logs.some((message) => message === 'Outbox published event_id=event-id'))
})

test('an expired event is terminally discarded and does not block subsequent events', async () => {
  const attempted: string[] = []
  const relay = new RelayUserOutbox(
    {
      pendingIds: async () => ['expired', 'fresh'],
      withPending: async (id, send) => {
        if (id === 'expired') return 'discarded'
        await send(event(id))
        return 'published'
      }
    },
    {
      publish: async (record) => {
        attempted.push(record.id)
      }
    }
  )
  assert.deepEqual(await relay.poll(10, new AbortController().signal), {
    published: ['fresh'],
    discarded: ['expired'],
    failedId: null
  })
  assert.deepEqual(attempted, ['fresh'])
})
