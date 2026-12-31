import type { OtpEmailJob } from '../domain/otp-email-job.ts'

export type EnqueueOtpEmail = (job: OtpEmailJob) => Promise<'saved' | 'ignored'>

export async function processOtpRequest(
  job: OtpEmailJob,
  enqueue: EnqueueOtpEmail,
  wait: (ms: number) => Promise<void>,
  now = () => new Date()
): Promise<'saved' | 'ignored' | 'expired' | 'exhausted'> {
  for (const delay of [0, 1000, 2000, 4000]) {
    const remaining = job.expiresAt.getTime() - now().getTime()
    if (remaining <= 0) return 'expired'
    if (delay) await wait(Math.min(delay, remaining))
    if (job.expiresAt.getTime() <= now().getTime()) return 'expired'

    try {
      return await enqueue(job)
    } catch {
      // Event and challenge IDs make ambiguous database commits safe to retry.
    }
  }

  return job.expiresAt.getTime() <= now().getTime() ? 'expired' : 'exhausted'
}
