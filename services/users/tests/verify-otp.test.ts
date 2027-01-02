import assert from 'node:assert/strict'
import test from 'node:test'
import { buildApp } from '../src/adapters/in/http.ts'
import { CryptoOtpSecrets, hashOtpCode } from '../src/adapters/out/otp-secrets.ts'
import { VerifyOtp } from '../src/application/verify-otp.ts'

const id = 'aaaaaaaa-0000-4000-8000-000000000001'
const user = { id, email: 'user@example.com', name: null }
const keys = { hashKey: Buffer.alloc(32, 1), deliveryKey: Buffer.alloc(32, 2) }
const code = '012345'
const digest = hashOtpCode(keys.hashKey, { email: user.email, challengeId: id }, code)
const token = { accessToken: 'test-only', expiresIn: 900 }

test('confirms a challenge using its stored email, preserves leading zeroes and returns a session', async (t) => {
  let issues = 0
  const verify = new VerifyOtp(
    {
      redeem: async (challengeId, matches, issue) => {
        assert.equal(challengeId, id)
        return matches(user.email, digest) ? issue(user) : null
      }
    },
    new CryptoOtpSecrets(keys),
    {
      issue: async (userId) => {
        assert.equal(userId, user.id)
        issues++
        return token
      }
    }
  )
  const app = await buildApp('development', false, undefined, undefined, verify)
  t.after(() => app.close())
  const submit = (code: string) =>
    app.inject({
      method: 'POST',
      url: '/auth/otp/verify',
      payload: { challengeId: id.toUpperCase(), code }
    })
  const wrong = await submit('987654')
  assert.equal(wrong.statusCode, 401)
  assert.deepEqual(wrong.json(), {
    data: null,
    metadata: {},
    error: { code: 'invalid_otp', message: 'Invalid or expired code.' }
  })
  assert.equal(issues, 0)
  const response = await submit(code)
  assert.equal(response.statusCode, 200)
  assert.equal(response.headers['cache-control'], 'no-store')
  assert.deepEqual(response.json(), {
    data: { user, ...token, tokenType: 'Bearer' },
    metadata: {},
    error: null
  })
  assert.equal(issues, 1)
})

test('rejects malformed credentials before verification and reports unavailable verification', async (t) => {
  const app = await buildApp()
  t.after(() => app.close())
  for (const payload of [
    { challengeId: id, code: 123456 },
    { challengeId: id, code: '12345' },
    { challengeId: id, code: '12345a' },
    { challengeId: 'invalid', code },
    { challengeId: id, code, email: user.email },
    { code },
    { challengeId: id }
  ]) {
    const response = await app.inject({ method: 'POST', url: '/auth/otp/verify', payload })
    assert.equal(response.statusCode, 400)
    assert.equal(response.json().error.code, 'invalid_request')
  }
  const response = await app.inject({
    method: 'POST',
    url: '/auth/otp/verify',
    payload: { challengeId: id, code }
  })
  assert.equal(response.statusCode, 503)
})
