import type { Pool } from 'pg'
import type {
  DeliveryOutcome,
  PendingUserOutbox,
  UserOutboxEvent
} from '../../application/relay-user-outbox.ts'

type OutboxRow = {
  id: string
  event_type: string
  occurred_at: Date
  expires_at: Date | null
  discard_reason: string | null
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
       WHERE published_at IS NULL AND discarded_at IS NULL
       ORDER BY occurred_at, id
       LIMIT $1`,
      [limit]
    )

    return result.rows.map((row) => row.id)
  }

  async withPending(
    id: string,
    deliver: (event: UserOutboxEvent) => Promise<void>
  ): Promise<DeliveryOutcome> {
    const client = await this.pool.connect()
    let destroy = false

    try {
      await client.query('BEGIN')

      // Recheck pending state under a per-event lock: other worker replicas skip it.
      const result = await client.query<OutboxRow>(
        `SELECT id, event_type, occurred_at, expires_at, payload,
                CASE
                  WHEN event_type = 'otp.requested.v1' THEN 'legacy_otp_request'
                  WHEN expires_at <= clock_timestamp() THEN 'expired'
                  ELSE NULL
                END AS discard_reason
         FROM public.user_outbox
         WHERE id = $1 AND published_at IS NULL AND discarded_at IS NULL
         FOR UPDATE SKIP LOCKED`,
        [id]
      )
      const row = result.rows[0]

      if (!row) {
        await client.query('COMMIT')
        return 'skipped'
      }

      if (row.discard_reason) {
        await client.query(
          'UPDATE public.user_outbox SET discarded_at = clock_timestamp(), discard_reason = $2 WHERE id = $1',
          [id, row.discard_reason]
        )
        await client.query('COMMIT')
        return 'discarded'
      }

      await deliver({
        id: row.id,
        eventType: row.event_type,
        occurredAt: row.occurred_at,
        expiresAt: row.expires_at,
        payload: row.payload
      })

      // A successful delivery means a positive broker confirmation and no basic.return.
      await client.query(
        'UPDATE public.user_outbox SET published_at = clock_timestamp() WHERE id = $1',
        [id]
      )
      await client.query('COMMIT')

      return 'published'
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
