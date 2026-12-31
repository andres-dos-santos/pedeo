import type { Pool } from 'pg'
import type { DeliveryOutcome, ProcessNextOtpEmail } from '../../application/deliver-otp-email.ts'
import type { EncryptedOtpDelivery } from '../../domain/otp-email-job.ts'

type JobRow = {
  event_id: string
  challenge_id: string
  email: string
  occurred_at: Date
  expires_at: Date
  delivery: EncryptedOtpDelivery
  attempt_count: number
}

export function otpDeliveryStore(pool: Pick<Pool, 'connect'>): ProcessNextOtpEmail {
  return async (process) => {
    const client = await pool.connect()
    let destroy = false

    try {
      await client.query('BEGIN')
      // Hold exactly one row lock across the bounded provider call. Other replicas skip this job.
      const { rows } = await client.query<JobRow>(
        `SELECT event_id, challenge_id, email, occurred_at, expires_at, delivery, attempt_count
          FROM public.otp_email_jobs
          WHERE sent_at IS NULL AND discarded_at IS NULL
            AND (next_attempt_at <= clock_timestamp() OR expires_at <= clock_timestamp())
          ORDER BY expires_at, event_id
          LIMIT 1 FOR UPDATE SKIP LOCKED`
      )
      const row = rows[0]
      let outcome: DeliveryOutcome | 'empty' = 'empty'

      if (row) {
        outcome = await process({
          eventId: row.event_id,
          challengeId: row.challenge_id,
          email: row.email,
          occurredAt: row.occurred_at,
          expiresAt: row.expires_at,
          delivery: row.delivery,
          attempts: row.attempt_count
        })

        if (outcome.kind === 'sent') {
          await client.query(
            `UPDATE public.otp_email_jobs SET sent_at = clock_timestamp(),
              resend_message_id = $2, attempt_count = attempt_count + 1 WHERE event_id = $1`,
            [row.event_id, outcome.providerId]
          )
        } else if (outcome.kind === 'discarded') {
          await client.query(
            `UPDATE public.otp_email_jobs SET discarded_at = clock_timestamp(),
              discard_reason = $2, attempt_count = attempt_count + 1 WHERE event_id = $1`,
            [row.event_id, outcome.reason]
          )
        } else if (outcome.kind === 'retry') {
          await client.query(
            `UPDATE public.otp_email_jobs SET attempt_count = attempt_count + 1,
              next_attempt_at = LEAST(expires_at, clock_timestamp() + $2::double precision * interval '1 millisecond')
              WHERE event_id = $1`,
            [row.event_id, Math.max(0, outcome.delayMs)]
          )
        }
      }

      await client.query('COMMIT')
      return outcome
    } catch {
      try {
        await client.query('ROLLBACK')
      } catch {
        destroy = true
      }
      // Provider acceptance may precede a failed commit; the next attempt uses the same key.
      throw new Error('OTP delivery transaction failed')
    } finally {
      client.release(destroy)
    }
  }
}
