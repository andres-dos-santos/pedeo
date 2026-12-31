import type { Pool } from 'pg'
import type { OtpChallengeStore, OtpRequestedEvent } from '../../application/request-otp.ts'
import type { OtpChallenge } from '../../domain/otp-challenge.ts'

export class PostgresOtpChallenges implements OtpChallengeStore {
  private readonly pool: Pick<Pool, 'connect'>

  constructor(pool: Pick<Pool, 'connect'>) {
    this.pool = pool
  }

  async createWithEvent(challenge: OtpChallenge, event: OtpRequestedEvent): Promise<void> {
    const client = await this.pool.connect()
    let destroy = false

    try {
      await client.query('BEGIN')

      await client.query(
        `INSERT INTO public.otp_challenges (id, email, code_hash, created_at, expires_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          challenge.id,
          challenge.email,
          challenge.codeHash,
          challenge.createdAt,
          challenge.expiresAt
        ]
      )

      await client.query(
        `INSERT INTO public.user_outbox (event_type, payload, occurred_at, expires_at)
         VALUES ($1, $2::jsonb, $3, $4)`,
        [event.type, JSON.stringify(event.payload), challenge.createdAt, challenge.expiresAt]
      )

      await client.query('COMMIT')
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
