import type { Pool, PoolClient } from 'pg'
import type { OtpChallengeStore, OtpRequestedEvent } from '../../application/request-otp.ts'
import type { Session } from '../../application/session.ts'
import type { OtpVerificationStore } from '../../application/verify-otp.ts'
import { type OtpChallenge, otpMaxAttempts } from '../../domain/otp-challenge.ts'
import type { User } from '../../domain/user.ts'

export class PostgresOtpChallenges implements OtpChallengeStore, OtpVerificationStore {
  private readonly pool: Pick<Pool, 'connect'>

  constructor(pool: Pick<Pool, 'connect'>) {
    this.pool = pool
  }

  async createWithEvent(challenge: OtpChallenge, event: OtpRequestedEvent): Promise<void> {
    await this.transaction(async (client) => {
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
    })
  }

  redeem(
    challengeId: string,
    matches: (email: string, storedHash: string) => boolean,
    issue: (user: User) => Promise<Session>
  ) {
    return this.transaction(async (client) => {
      const {
        rows: [challenge]
      } = await client.query<{ email: string; code_hash: string }>(
        `SELECT email, code_hash FROM public.otp_challenges
         WHERE id = $1 AND used_at IS NULL AND attempts < $2 AND expires_at > clock_timestamp()
         FOR UPDATE`,
        [challengeId, otpMaxAttempts]
      )
      if (!challenge) return null

      const valid = matches(challenge.email, challenge.code_hash)
      const attempt = await client.query(
        `UPDATE public.otp_challenges
         SET attempts = attempts + 1, used_at = CASE WHEN $2 THEN statement_timestamp() END
         WHERE id = $1 AND expires_at > statement_timestamp()`,
        [challengeId, valid]
      )
      if (!valid || !attempt.rowCount) return null

      const {
        rows: [user]
      } = await client.query<User>(
        `INSERT INTO public.users (provider, provider_subject, email) VALUES ('email', $1::text, $1::text)
         ON CONFLICT (provider, provider_subject)
         DO UPDATE SET updated_at = now()
         RETURNING id, email, name`,
        [challenge.email]
      )
      return issue(user)
    })
  }

  private async transaction<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect()
    let destroy = false

    try {
      await client.query('BEGIN')
      const result = await run(client)
      await client.query('COMMIT')
      return result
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
