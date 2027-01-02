import type { User } from '../domain/user.ts'
import { type AccessTokenIssuer, issueSession, type Session } from './session.ts'

export interface OtpVerificationStore {
  redeem(
    challengeId: string,
    matches: (email: string, storedHash: string) => boolean,
    issue: (user: User) => Promise<Session>
  ): Promise<Session | null>
}

export interface OtpVerifier {
  matches(challengeId: string, email: string, code: string, storedHash: string): boolean
}

export class VerifyOtp {
  private readonly store: OtpVerificationStore
  private readonly verifier: OtpVerifier
  private readonly tokens: AccessTokenIssuer

  constructor(store: OtpVerificationStore, verifier: OtpVerifier, tokens: AccessTokenIssuer) {
    this.store = store
    this.verifier = verifier
    this.tokens = tokens
  }

  execute(challengeId: string, code: string) {
    const id = challengeId.toLowerCase()
    return this.store.redeem(
      id,
      (email, storedHash) => this.verifier.matches(id, email, code, storedHash),
      (user) => issueSession(this.tokens, user)
    )
  }
}
