import { errors, jwtVerify, SignJWT } from 'jose'
import type { AccessTokenIssuer } from '../../application/session.ts'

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

  async verify(token: string): Promise<string | null> {
    try {
      const { payload } = await jwtVerify(token, this.secret, {
        algorithms: ['HS256'],
        issuer: 'pedeo-users',
        audience: 'pedeo-api',
        typ: 'JWT',
        requiredClaims: ['exp', 'iat', 'sub']
      })
      return typeof payload.sub === 'string' &&
        /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(payload.sub)
        ? payload.sub
        : null
    } catch (error) {
      if (error instanceof errors.JOSEError) return null
      throw error
    }
  }
}
