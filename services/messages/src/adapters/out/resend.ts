import type { SendOtpEmail } from '../../application/deliver-otp-email.ts'

export type ResendConfig = { apiKey: string; from: string }

export function resendConfig(env: NodeJS.ProcessEnv): ResendConfig | undefined {
  const apiKey = env.RESEND_API_KEY
  const from = env.RESEND_FROM_EMAIL
  // The default local/CI setup has no Resend credentials and must never send mail.
  if (!apiKey && !from) return undefined
  if (!apiKey?.trim() || /\s/.test(apiKey)) throw new Error('Invalid RESEND_API_KEY')
  if (!from?.trim() || /[\r\n\0]/.test(from)) throw new Error('Invalid RESEND_FROM_EMAIL')
  return { apiKey, from: from.trim() }
}

function retryAfter(value: string | null, now: number): number | undefined {
  if (!value) return undefined
  const seconds = Number(value)
  const delay = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(value) - now
  return Number.isFinite(delay) && delay >= 0 ? Math.min(delay, 300_000) : undefined
}

export function resendOtpSender(
  config: ResendConfig,
  request: typeof fetch = fetch,
  now = () => Date.now()
): SendOtpEmail {
  return async (email, shutdown) => {
    const remaining = email.expiresAt.getTime() - now()
    if (remaining <= 0 || shutdown.aborted) return { kind: 'retry' }

    try {
      // Bound the local HTTP request by the challenge deadline; remote acceptance can still be ambiguous.
      const signal = AbortSignal.any([
        shutdown,
        AbortSignal.timeout(Math.max(1, Math.min(5000, remaining)))
      ])
      const response = await request('https://api.resend.com/emails', {
        method: 'POST',
        redirect: 'error',
        signal,
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': `pedeo/otp/${email.challengeId}`,
          'User-Agent': 'Pedeo/1.0'
        },
        body: JSON.stringify({
          from: config.from,
          to: [email.recipient],
          subject: 'Seu código de acesso ao Pedeo',
          text: `Seu código de acesso ao Pedeo é: ${email.code}.\n\nO código é válido por cinco minutos a partir da solicitação. Se você não solicitou este acesso, ignore este e-mail.`
        })
      })

      if (response.ok) {
        const body: unknown = await response.json()
        if (
          body &&
          typeof body === 'object' &&
          'id' in body &&
          typeof body.id === 'string' &&
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.id) &&
          body.id.length === 36
        ) {
          return { kind: 'accepted', providerId: body.id }
        }
        // An ambiguous response must be retried with exactly the same idempotency key.
        return { kind: 'retry' }
      }

      if (response.status === 409) {
        const body: unknown = await response.json().catch(() => null)
        if (
          body &&
          typeof body === 'object' &&
          'name' in body &&
          body.name === 'invalid_idempotent_request'
        ) {
          // Different payload for an already-used key: never generate another key.
          return { kind: 'rejected' }
        }
        return { kind: 'retry' }
      }

      if (response.status === 408 || response.status === 429 || response.status >= 500) {
        await response.body?.cancel().catch(() => {})
        return {
          kind: 'retry',
          retryAfterMs: retryAfter(response.headers.get('retry-after'), now())
        }
      }

      // Other 4xx responses are permanent rejections, e.g. invalid sender or credentials.
      await response.body?.cancel().catch(() => {})
      return { kind: 'rejected' }
    } catch {
      return { kind: 'retry' }
    }
  }
}
