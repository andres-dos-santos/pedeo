import type { Pool } from 'pg'
import type { EnqueueOtpEmail } from '../../application/otp-requested.ts'

export function otpEmailStore(pool: Pick<Pool, 'query'>): EnqueueOtpEmail {
  return async (job) => {
    // The database is the final expiry and idempotency gate, including concurrent consumers.
    const result = await pool.query(
      `INSERT INTO public.otp_email_jobs
         (event_id, challenge_id, email, occurred_at, expires_at, delivery)
       SELECT $1, $2, $3, $4::timestamptz, $5::timestamptz, $6::jsonb
       WHERE $5::timestamptz > clock_timestamp()
       ON CONFLICT DO NOTHING`,
      [
        job.eventId,
        job.challengeId,
        job.email,
        job.occurredAt,
        job.expiresAt,
        JSON.stringify(job.delivery)
      ]
    )

    return result.rowCount === 1 ? 'saved' : 'ignored'
  }
}
