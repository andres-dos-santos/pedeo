import { createRemoteJWKSet, errors, type JWTVerifyGetKey, jwtVerify } from 'jose'
import {
  AuthenticationUnavailable,
  type GoogleIdentityVerifier,
  InvalidGoogleToken
} from '../../application/sign-in-with-google.ts'
import type { GoogleIdentity } from '../../domain/user.ts'

const googleKeys = new URL('https://www.googleapis.com/oauth2/v3/certs')

export class GoogleIdTokenVerifier implements GoogleIdentityVerifier {
  private readonly clientId: string
  private readonly keys: JWTVerifyGetKey

  constructor(clientId: string, keys: JWTVerifyGetKey = createRemoteJWKSet(googleKeys)) {
    this.clientId = clientId
    this.keys = keys
  }

  async verify(idToken: string): Promise<GoogleIdentity> {
    try {
      const { payload } = await jwtVerify(idToken, this.keys, {
        algorithms: ['RS256'],
        issuer: ['https://accounts.google.com', 'accounts.google.com'],
        audience: this.clientId,
        requiredClaims: ['sub', 'iat', 'exp'],
        maxTokenAge: '1h'
      })

      if (
        payload.aud !== this.clientId ||
        typeof payload.sub !== 'string' ||
        !/^[\x21-\x7e]{1,255}$/.test(payload.sub) ||
        payload.email_verified !== true ||
        typeof payload.email !== 'string' ||
        payload.email.length > 320 ||
        !/^[^\s@]+@[^\s@]+$/.test(payload.email)
      ) {
        throw new InvalidGoogleToken()
      }

      return {
        subject: payload.sub,
        email: payload.email,
        name: typeof payload.name === 'string' && payload.name.length <= 200 ? payload.name : null,
        imageUrl: typeof payload.picture === 'string' && payload.picture ? payload.picture : null
      }
    } catch (error) {
      if (
        error instanceof InvalidGoogleToken ||
        error instanceof errors.JWTExpired ||
        error instanceof errors.JWTClaimValidationFailed ||
        error instanceof errors.JWTInvalid ||
        error instanceof errors.JWSInvalid ||
        error instanceof errors.JWSSignatureVerificationFailed ||
        error instanceof errors.JOSEAlgNotAllowed ||
        error instanceof errors.JOSENotSupported ||
        error instanceof errors.JWKSNoMatchingKey
      ) {
        throw new InvalidGoogleToken()
      }

      throw new AuthenticationUnavailable()
    }
  }
}
