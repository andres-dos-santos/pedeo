import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { SignJWT } from 'jose'
import { sessionVerifier } from '../src/adapters/out/session.ts'

test('accepts only a current Users API session with a user UUID', async () => {
  const secret = 'store-test-only-session-secret-value'
  const key = new TextEncoder().encode(secret)
  const verify = sessionVerifier(secret)
  const id = randomUUID()
  const claims = {
    iss: 'pedeo-users',
    aud: 'pedeo-api',
    sub: id,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 120
  }
  const token = (overrides: object) =>
    new SignJWT({ ...claims, ...overrides })
      .setProtectedHeader({ typ: 'JWT', alg: 'HS256' })
      .sign(key)
  assert.equal(await verify(await token({})), id)
  for (const invalid of [{ iss: 'other' }, { aud: 'other' }, { sub: 'invalid' }, { exp: 1 }]) {
    assert.equal(await verify(await token(invalid)), null)
  }
  assert.equal(await verify('invalid'), null)
})
