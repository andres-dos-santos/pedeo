import { setTimeout as sleep } from 'node:timers/promises'
import type { ProcessNextOtpEmail, ProcessOtpEmail } from '../../application/deliver-otp-email.ts'

export async function runOtpDeliveryWorker(
  next: ProcessNextOtpEmail,
  process: ProcessOtpEmail,
  signal: AbortSignal
) {
  console.info('OTP email delivery worker started')
  while (!signal.aborted) {
    try {
      const result = await next(process)
      if (result !== 'empty' && result.kind !== 'cancelled') {
        console.info(
          'OTP email delivery:',
          result.kind,
          result.kind === 'discarded' ? result.reason : ''
        )
      }
    } catch {
      console.warn('OTP email delivery transaction failed; retrying')
    }

    // One job per second per worker keeps the MVP's provider traffic bounded.
    await sleep(1000, undefined, { signal }).catch(() => {})
  }
}
