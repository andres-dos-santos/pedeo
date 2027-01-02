import assert from 'node:assert/strict'
import test from 'node:test'
import SwaggerParser from '@apidevtools/swagger-parser'
import { Ajv } from 'ajv'
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  type JWTPayload,
  jwtVerify,
  SignJWT
} from 'jose'
import { buildApp } from '../src/adapters/in/http.ts'
import { PedeoAccessTokenIssuer } from '../src/adapters/out/access-token.ts'
import { GoogleIdTokenVerifier } from '../src/adapters/out/google-identity.ts'
import {
  AuthenticationUnavailable,
  InvalidGoogleToken,
  SignInWithGoogle
} from '../src/application/sign-in-with-google.ts'
import type { GoogleIdentity, User } from '../src/domain/user.ts'

const clientId = 'test-client.apps.googleusercontent.com'
const secret = 'test-secret-only-for-tests-32-bytes-plus'
const sampleUser = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'user@example.com',
  name: 'Example'
}
const identity = {
  subject: 'google123',
  email: sampleUser.email,
  name: sampleUser.name,
  imageUrl: 'https://example.com/avatar.jpg'
}

const { publicKey, privateKey } = await generateKeyPair('RS256')
const jwk = { ...(await exportJWK(publicKey)), kid: 'test-key', alg: 'RS256' }
const keys = createLocalJWKSet({ keys: [jwk] })
const verifier = new GoogleIdTokenVerifier(clientId, keys)

function signedToken(overrides: JWTPayload = {}, key = privateKey) {
  const now = Math.floor(Date.now() / 1000)
  return new SignJWT({
    iss: 'https://accounts.google.com',
    aud: clientId,
    sub: identity.subject,
    email: identity.email,
    email_verified: true,
    name: identity.name,
    picture: identity.imageUrl,
    iat: now,
    exp: now + 3600,
    ...overrides
  })
    .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
    .sign(key)
}

test('authenticates only verified signed Google identity claims', async () => {
  assert.deepEqual(await verifier.verify(await signedToken()), identity)
  const minimal = await verifier.verify(await signedToken({ name: undefined, picture: undefined }))
  assert.equal(minimal.name, null)
  assert.equal(minimal.imageUrl, null)
})

test('rejects malformed tokens and invalid claims or signature', async () => {
  const now = Math.floor(Date.now() / 1000)
  const other = await generateKeyPair('RS256')
  const cases = [
    'not.a.jwt',
    await signedToken({ iss: 'https://example.com' }),
    await signedToken({ aud: 'another-client' }),
    await signedToken({ exp: now - 1 }),
    await signedToken({ iat: now + 60 }),
    await signedToken({ iat: now - 3601 }),
    await signedToken({ sub: undefined }),
    await signedToken({ sub: '' }),
    await signedToken({ email_verified: false }),
    await signedToken({ email_verified: 'true' }),
    await signedToken({ email: undefined }),
    await signedToken({}, other.privateKey),
    await new SignJWT({ sub: identity.subject })
      .setProtectedHeader({ alg: 'HS256' })
      .sign(new TextEncoder().encode(secret))
  ]
  for (const token of cases) {
    await assert.rejects(verifier.verify(token), InvalidGoogleToken)
  }
})

test('reports key-provider failure as unavailable rather than accepting a token', async () => {
  const unavailable = new GoogleIdTokenVerifier(clientId, async () => {
    throw new Error('network down')
  })
  await assert.rejects(unavailable.verify(await signedToken()), AuthenticationUnavailable)
})

test('issues an expiring Pedeo access token with the local user ID', async () => {
  assert.throws(() => new PedeoAccessTokenIssuer('too-short'), /JWT_SECRET/)
  const tokens = new PedeoAccessTokenIssuer(secret)
  const result = await tokens.issue(sampleUser.id)
  const { payload } = await jwtVerify(result.accessToken, new TextEncoder().encode(secret), {
    algorithms: ['HS256'],
    issuer: 'pedeo-users',
    audience: 'pedeo-api'
  })
  assert.equal(payload.sub, sampleUser.id)
  assert.equal(result.expiresIn, 900)
  assert.equal(Number(payload.exp) - Number(payload.iat), 900)
  assert.equal(payload.email, undefined)
})

test('repeated sign-in resolves the same user by Google subject, never by email', async () => {
  const accounts = new Map<string, User>()
  let current: GoogleIdentity = identity
  const auth = new SignInWithGoogle(
    { verify: async () => current },
    {
      findOrCreate: async (profile) => {
        const user = {
          id: accounts.get(profile.subject)?.id ?? String(accounts.size + 1),
          email: profile.email,
          name: profile.name
        }
        accounts.set(profile.subject, user)
        return user
      }
    },
    { issue: async (userId) => ({ accessToken: userId, expiresIn: 900 }) }
  )
  const first = await auth.execute('google-token')
  current = { ...identity, email: 'new@example.com' }
  const second = await auth.execute('another-google-token')
  current = { ...current, subject: 'distinct-google-account' }
  const third = await auth.execute('different-account-token')

  assert.equal(first.user.id, second.user.id)
  assert.equal(second.user.email, 'new@example.com')
  assert.notEqual(second.user.id, third.user.id)
  assert.equal(accounts.size, 2)
  assert.equal(second.accessToken, second.user.id)
})

test('does not touch persistence or issue tokens after rejected verification', async () => {
  const auth = new SignInWithGoogle(
    {
      verify: async () => {
        throw new InvalidGoogleToken()
      }
    },
    {
      findOrCreate: async () => {
        assert.fail('must not persist')
      }
    },
    {
      issue: async () => {
        assert.fail('must not issue')
      }
    }
  )
  await assert.rejects(auth.execute('invalid'), InvalidGoogleToken)
})

test('does not issue a token when user persistence fails', async () => {
  const auth = new SignInWithGoogle(
    { verify: async () => identity },
    {
      findOrCreate: async () => {
        throw new Error('database failure')
      }
    },
    {
      issue: async () => {
        assert.fail('must not issue')
      }
    }
  )
  await assert.rejects(auth.execute('valid'), /database failure/)
})

test('HTTP response matches Swagger and never returns the Google ID token', async (t) => {
  const auth = new SignInWithGoogle(
    verifier,
    { findOrCreate: async () => sampleUser },
    new PedeoAccessTokenIssuer(secret)
  )
  const app = await buildApp('development', false, auth)
  t.after(() => app.close())

  const idToken = await signedToken()
  const response = await app.inject({ method: 'POST', url: '/auth/google', payload: { idToken } })
  assert.equal(response.statusCode, 200)
  assert.equal(response.headers['cache-control'], 'no-store')
  const body = response.json()
  assert.deepEqual(body, {
    data: {
      user: sampleUser,
      accessToken: body.data.accessToken,
      expiresIn: 900,
      tokenType: 'Bearer'
    },
    metadata: {},
    error: null
  })
  assert.notEqual(body.data.accessToken, idToken)

  const doc = (await app.inject('/openapi.json')).json()
  await SwaggerParser.validate(structuredClone(doc))
  const operation = doc.paths['/auth/google'].post
  assert.equal(operation.operationId, 'signInWithGoogle')
  assert.deepEqual(operation.security, [])
  const schema = operation.responses['200'].content['application/json'].schema
  const validate = new Ajv({ validateFormats: false }).addKeyword('example').compile(schema)
  assert.ok(validate(body), JSON.stringify(validate.errors))
  assert.equal(validate({ ...body, extra: true }), false)
  assert.deepEqual(Object.keys(operation.responses).sort(), [
    '200',
    '400',
    '401',
    '413',
    '415',
    '500',
    '503'
  ])
})

test('returns the standard envelope on rejected, missing, and unavailable authentication', async (t) => {
  const app = await buildApp('production', false, {
    execute: async (input) => {
      if (input === 'invalid') throw new InvalidGoogleToken()
      if (input === 'unavailable') throw new AuthenticationUnavailable()
      throw new Error('sensitive database details')
    }
  })
  t.after(() => app.close())
  const cases = [
    [{}, 400, 'invalid_request', 'Invalid request.'],
    [{ idToken: '' }, 400, 'invalid_request', 'Invalid request.'],
    [{ idToken: ['invalid'] }, 400, 'invalid_request', 'Invalid request.'],
    [{ idToken: 123 }, 400, 'invalid_request', 'Invalid request.'],
    [
      { idToken: 'invalid', email: 'forged@example.com' },
      400,
      'invalid_request',
      'Invalid request.'
    ],
    [{ idToken: 'a'.repeat(8193) }, 400, 'invalid_request', 'Invalid request.'],
    [{ idToken: 'a'.repeat(17000) }, 413, 'invalid_request', 'Invalid request.'],
    [{ idToken: 'invalid' }, 401, 'invalid_google_token', 'Invalid Google ID token.'],
    [{ idToken: 'unavailable' }, 503, 'authentication_unavailable', 'Authentication unavailable.'],
    [{ idToken: 'error' }, 500, 'internal_error', 'Internal server error.']
  ] as const
  const unsupported = await app.inject({
    method: 'POST',
    url: '/auth/google',
    headers: { 'content-type': 'application/octet-stream' },
    payload: 'invalid'
  })
  assert.equal(unsupported.statusCode, 415)
  assert.deepEqual(unsupported.json(), {
    data: null,
    metadata: {},
    error: { code: 'invalid_request', message: 'Invalid request.' }
  })
  for (const [payload, status, code, message] of cases) {
    const response = await app.inject({ method: 'POST', url: '/auth/google', payload })
    assert.equal(response.statusCode, status)
    assert.deepEqual(response.json(), { data: null, metadata: {}, error: { code, message } })
  }
})

test('authentication is disabled without configuration, while health remains available', async (t) => {
  const app = await buildApp('production')
  t.after(() => app.close())
  const response = await app.inject({
    method: 'POST',
    url: '/auth/google',
    payload: { idToken: 'token' }
  })
  assert.equal(response.statusCode, 503)
  assert.deepEqual(response.json(), {
    data: null,
    metadata: {},
    error: { code: 'authentication_unavailable', message: 'Authentication unavailable.' }
  })
  assert.equal((await app.inject('/health')).statusCode, 200)
})
