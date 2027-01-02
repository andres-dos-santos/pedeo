import { errors, jwtVerify } from 'jose'

export function sessionVerifier(secret: string) {
  const key = new TextEncoder().encode(secret)
  if (key.length < 32) throw new Error('JWT_SECRET must be at least 32 bytes')

  return async (token: string) => {
    try {
      const { payload } = await jwtVerify(token, key, {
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
