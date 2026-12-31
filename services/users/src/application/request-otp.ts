import {
  type EncryptedOtp,
  type OtpChallenge,
  type OtpContext,
  otpLifetimeMs
} from '../domain/otp-challenge.ts'
import { otpEmail } from '../domain/otp-email.ts'

export type OtpRequestedEvent = {
  type: 'otp.requested.v2'
  payload: {
    challenge_id: string
    email: string
    expires_at: string
    delivery: EncryptedOtp
  }
}

export interface OtpChallengeStore {
  createWithEvent(challenge: OtpChallenge, event: OtpRequestedEvent): Promise<void>
}

export interface OtpSecrets {
  newId(): string
  protect(context: OtpContext): { codeHash: string; delivery: EncryptedOtp }
}

export class RequestOtp {
  private readonly store: OtpChallengeStore
  private readonly secrets: OtpSecrets
  private readonly now: () => Date

  constructor(store: OtpChallengeStore, secrets: OtpSecrets, now = () => new Date()) {
    this.store = store
    this.secrets = secrets
    this.now = now
  }

  async execute(email: string) {
    const address = otpEmail(email)
    const id = this.secrets.newId()
    const createdAt = this.now()
    const expiresAt = new Date(createdAt.getTime() + otpLifetimeMs)
    const context = { challengeId: id, email: address, expiresAt: expiresAt.toISOString() }

    // The application never receives the plaintext OTP.
    const { codeHash, delivery } = this.secrets.protect(context)

    await this.store.createWithEvent(
      { id, email: address, codeHash, createdAt, expiresAt, attempts: 0, usedAt: null },
      {
        type: 'otp.requested.v2',
        payload: { challenge_id: id, email: address, expires_at: context.expiresAt, delivery }
      }
    )

    return { status: 'accepted' as const, challengeId: id, expiresAt: context.expiresAt }
  }
}
