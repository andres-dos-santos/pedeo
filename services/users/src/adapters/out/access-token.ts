import { SignJWT } from 'jose'
import type { AccessTokenIssuer } from '../../application/sign-in-with-google.ts'

const expiresIn = 15 * 60

export class PedeoAccessTokenIssuer implements AccessTokenIssuer {
  private readonly secret: Uint8Array

  constructor(secret: string) {
    this.secret = new TextEncoder().encode(secret)
    if (this.secret.length < 32) throw new Error('JWT_SECRET must be at least 32 bytes')
  }

  async issue(userId: string) {
    const accessToken = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(userId)
      .setIssuer('pedeo-users')
      .setAudience('pedeo-api')
      .setIssuedAt()
      .setExpirationTime(`${expiresIn}s`)
      .sign(this.secret)

    return { accessToken, expiresIn }
  }
}
