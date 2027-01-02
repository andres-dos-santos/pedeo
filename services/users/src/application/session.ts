import type { User } from '../domain/user.ts'

export class InvalidSession extends Error {}

export interface SessionVerifier {
  verify(token: string): Promise<string | null>
}

export interface AccessTokenIssuer {
  issue(userId: string): Promise<{ accessToken: string; expiresIn: number }>
}

export async function issueSession(tokens: AccessTokenIssuer, user: User) {
  const token = await tokens.issue(user.id)
  return { user, ...token, tokenType: 'Bearer' as const }
}

export type Session = Awaited<ReturnType<typeof issueSession>>
