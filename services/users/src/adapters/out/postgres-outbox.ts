import type { Pool } from 'pg'
import type { OtpOutbox, OtpRequestedEvent } from '../../application/request-otp.ts'

export class PostgresUserOutbox implements OtpOutbox {
  private readonly pool: Pick<Pool, 'query'>

  constructor(pool: Pick<Pool, 'query'>) {
    this.pool = pool
  }

  async enqueue(event: OtpRequestedEvent): Promise<void> {
    await this.pool.query(
      `INSERT INTO public.user_outbox (event_type, payload)
       VALUES ($1, $2::jsonb)`,
      [event.type, JSON.stringify(event.payload)]
    )
  }
}
