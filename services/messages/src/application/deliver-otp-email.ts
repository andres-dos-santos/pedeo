import type { OtpEmailJob } from '../domain/otp-email-job.ts'

export type PendingOtpEmail = OtpEmailJob & { attempts: number }

export type SendOtpEmail = (
  email: { challengeId: string; recipient: string; code: string; expiresAt: Date },
  signal: AbortSignal
) => Promise<
  | { kind: 'accepted'; providerId: string }
  | { kind: 'retry'; retryAfterMs?: number }
  | { kind: 'rejected' }
>

export type DeliveryOutcome =
  | { kind: 'sent'; providerId: string }
  | { kind: 'retry'; delayMs: number }
  | { kind: 'discarded'; reason: 'expired' | 'invalid_delivery' | 'provider_rejected' }
  | { kind: 'cancelled' }

export type ProcessOtpEmail = (job: PendingOtpEmail) => Promise<DeliveryOutcome>
export type ProcessNextOtpEmail = (process: ProcessOtpEmail) => Promise<DeliveryOutcome | 'empty'>

export function deliverOtpEmail(
  decrypt: (job: OtpEmailJob) => string,
  send: SendOtpEmail,
  signal: AbortSignal,
  now = () => new Date()
): ProcessOtpEmail {
  return async (job) => {
    if (signal.aborted) return { kind: 'cancelled' }
    if (job.expiresAt.getTime() <= now().getTime()) {
      return { kind: 'discarded', reason: 'expired' }
    }

    let code: string
    try {
      code = decrypt(job)
    } catch {
      return { kind: 'discarded', reason: 'invalid_delivery' }
    }

    if (signal.aborted) return { kind: 'cancelled' }
    if (job.expiresAt.getTime() <= now().getTime()) {
      return { kind: 'discarded', reason: 'expired' }
    }

    let result: Awaited<ReturnType<SendOtpEmail>>
    try {
      result = await send(
        { challengeId: job.challengeId, recipient: job.email, code, expiresAt: job.expiresAt },
        signal
      )
    } catch {
      result = { kind: 'retry' }
    }

    // A confirmed acceptance is recorded even if shutdown or expiry occurred during the HTTP call.
    if (result.kind === 'accepted') return { kind: 'sent', providerId: result.providerId }
    if (signal.aborted) return { kind: 'cancelled' }
    if (job.expiresAt.getTime() <= now().getTime()) {
      return { kind: 'discarded', reason: 'expired' }
    }
    if (result.kind === 'rejected') return { kind: 'discarded', reason: 'provider_rejected' }

    const backoff = Math.min(30_000, 1000 * 2 ** Math.min(job.attempts, 5))
    const remaining = job.expiresAt.getTime() - now().getTime()
    return {
      kind: 'retry',
      delayMs: Math.max(0, Math.min(remaining, Math.max(backoff, result.retryAfterMs ?? 0)))
    }
  }
}
