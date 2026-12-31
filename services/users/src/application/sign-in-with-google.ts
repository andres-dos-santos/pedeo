import type { GoogleIdentity, User } from '../domain/user.ts'

export class InvalidGoogleToken extends Error {}
export class AuthenticationUnavailable extends Error {}

export interface GoogleIdentityVerifier {
  verify(idToken: string): Promise<GoogleIdentity>
}

export interface GoogleUserRepository {
  findOrCreate(identity: GoogleIdentity): Promise<User>
}

export interface AccessTokenIssuer {
  issue(userId: string): Promise<{ accessToken: string; expiresIn: number }>
}

export class SignInWithGoogle {
  private readonly verifier: GoogleIdentityVerifier
  private readonly users: GoogleUserRepository
  private readonly tokens: AccessTokenIssuer

  constructor(
    verifier: GoogleIdentityVerifier,
    users: GoogleUserRepository,
    tokens: AccessTokenIssuer
  ) {
    this.verifier = verifier
    this.users = users
    this.tokens = tokens
  }

  async execute(idToken: string) {
    const identity = await this.verifier.verify(idToken)

    const user = await this.users.findOrCreate(identity)

    const token = await this.tokens.issue(user.id)

    return { user, ...token, tokenType: 'Bearer' as const }
  }
}
