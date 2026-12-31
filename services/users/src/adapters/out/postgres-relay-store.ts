import type { Pool } from 'pg'
import type { PendingUserOutbox, UserOutboxEvent } from '../../application/relay-user-outbox.ts'

type OutboxRow = {
  id: string
  event_type: string
  occurred_at: Date
  payload: Record<string, unknown>
}

export class PostgresRelayStore implements PendingUserOutbox {
  private readonly pool: Pick<Pool, 'query' | 'connect'>

  constructor(pool: Pick<Pool, 'query' | 'connect'>) {
    this.pool = pool
  }

  async pendingIds(limit: number): Promise<string[]> {
    const result = await this.pool.query<{ id: string }>(
      `SELECT id FROM public.user_outbox
       WHERE published_at IS NULL
       ORDER BY occurred_at, id
       LIMIT $1`,
      [limit]
    )

    return result.rows.map((row) => row.id)
  }

  async withPending(
    id: string,
    deliver: (event: UserOutboxEvent) => Promise<void>
  ): Promise<boolean> {
    const client = await this.pool.connect()
    let destroy = false

    try {
      await client.query('BEGIN')

      // Recheck pending state under a per-event lock: other worker replicas skip it.
      const result = await client.query<OutboxRow>(
        `SELECT id, event_type, occurred_at, payload
         FROM public.user_outbox
         WHERE id = $1 AND published_at IS NULL
         FOR UPDATE SKIP LOCKED`,
        [id]
      )
      const row = result.rows[0]

      if (!row) {
        await client.query('COMMIT')
        return false
      }

      await deliver({
        id: row.id,
        eventType: row.event_type,
        occurredAt: row.occurred_at,
        payload: row.payload
      })

      // A successful delivery means a positive broker confirmation and no basic.return.
      await client.query(
        'UPDATE public.user_outbox SET published_at = clock_timestamp() WHERE id = $1',
        [id]
      )
      await client.query('COMMIT')

      return true
    } catch (error) {
      try {
        await client.query('ROLLBACK')
      } catch {
        destroy = true
      }

      throw error
    } finally {
      client.release(destroy)
    }
  }
}
