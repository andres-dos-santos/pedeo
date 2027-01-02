import assert from 'node:assert/strict'
import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { buildApp } from '../src/adapters/in/http.ts'
import { PedeoAccessTokenIssuer } from '../src/adapters/out/access-token.ts'
import { CryptoOtpSecrets, hashOtpCode } from '../src/adapters/out/otp-secrets.ts'
import { PostgresOtpChallenges } from '../src/adapters/out/postgres-otp-challenges.ts'
import { PostgresGoogleUsers } from '../src/adapters/out/postgres-users.ts'
import { PostgresDevices } from '../src/adapters/out/postgres-devices.ts'
import { RegisterDevice } from '../src/application/register-device.ts'
import { VerifyOtp } from '../src/application/verify-otp.ts'

const pool = new Pool()
const email = `otp-test-${randomUUID()}@example.invalid`
const keys = { hashKey: randomBytes(32), deliveryKey: randomBytes(32) }
const store = new PostgresOtpChallenges(pool)
const secrets = new CryptoOtpSecrets(keys)
const tokens = new PedeoAccessTokenIssuer(randomBytes(32).toString('hex'))
const verify = new VerifyOtp(store, secrets, tokens)
const app = await buildApp(undefined, false, undefined, undefined, verify, new RegisterDevice(tokens, new PostgresDevices(pool)))
const code = String(randomInt(1_000_000)).padStart(6, '0')
const wrong = code === '000000' ? '000001' : '000000'

async function seed(expired = false) {
  const challengeId = randomUUID()
  const hash = hashOtpCode(keys.hashKey, { challengeId, email }, code)
  await pool.query(
    `INSERT INTO public.otp_challenges (id,email,code_hash,created_at,expires_at)
     VALUES ($1,$2,$3,now()-interval '6 minutes',now()+$4::interval)`,
    [challengeId, email, hash, expired ? '-1 minute' : '5 minutes']
  )
  return challengeId
}

const submit = (challengeId, input = code) =>
  app.inject({ method: 'POST', url: '/auth/otp/verify', payload: { challengeId, code: input } })

try {
  const googleUsers = new PostgresGoogleUsers(pool)
  const profile = { subject: email, email, name: null, imageUrl: null }
  const google = await googleUsers.findOrCreate(profile)
  const imageUrl = 'https://example.com/avatar.jpg'
  assert.equal((await googleUsers.findOrCreate({ ...profile, imageUrl })).id, google.id)
  const id = await seed()
  const responses = await Promise.all([submit(id), submit(id)])
  assert.deepEqual(responses.map(response => response.statusCode).sort(), [200, 401])
  const { user } = responses.find(response => response.statusCode === 200).json().data
  assert.equal(user.email, email)
  assert.notEqual(user.id, google.id)
  const identities = await pool.query(
    'SELECT id, provider, provider_subject, image_url FROM public.users WHERE email = $1 ORDER BY provider',
    [email]
  )
  assert.deepEqual(identities.rows, [
    { id: user.id, provider: 'email', provider_subject: email, image_url: null },
    { id: google.id, provider: 'google', provider_subject: email, image_url: imageUrl }
  ])

  const subsequent = await submit(await seed())
  assert.equal(subsequent.statusCode, 200)
  assert.equal(subsequent.json().data.user.id, user.id)

  const device = { installationId: randomUUID(), platform: 'android', brand: 'Google',
    model: 'Pixel', osVersion: '16', appVersion: '1.0', notificationPermission: 'granted', notificationToken: randomUUID() }
  const putDevice = (payload, accessToken = subsequent.json().data.accessToken) =>
    app.inject({ method: 'PUT', url: '/devices', headers: { authorization: `Bearer ${accessToken}` }, payload })
  assert.equal((await putDevice(device)).statusCode, 200)
  assert.equal((await putDevice(device, (await tokens.issue(google.id)).accessToken)).statusCode, 409)
  const savedDevice = async () => (await pool.query(
    'SELECT installation_id, notification_permission, notification_token FROM public.devices WHERE user_id = $1', [user.id])).rows
  assert.deepEqual(await savedDevice(), [{ installation_id: device.installationId, notification_permission: 'granted', notification_token: device.notificationToken }])
  assert.equal((await putDevice({ ...device, notificationToken: null })).statusCode, 200)
  assert.equal((await savedDevice())[0].notification_token, device.notificationToken)
  assert.equal((await putDevice({ ...device, notificationPermission: 'denied', notificationToken: null })).statusCode, 200)
  assert.deepEqual(await savedDevice(), [{ installation_id: device.installationId, notification_permission: 'denied', notification_token: null }])

  const locked = await seed()
  const failures = await Promise.all(Array.from({ length: 8 }, () => submit(locked, wrong)))
  assert.ok(failures.every(response => response.statusCode === 401))
  assert.equal((await submit(locked)).statusCode, 401)
  const { rows: [challenge] } = await pool.query(
    'SELECT attempts,used_at FROM public.otp_challenges WHERE id=$1', [locked]
  )
  assert.deepEqual(challenge, { attempts: 5, used_at: null })
  assert.equal((await submit(await seed(true))).statusCode, 401)
  assert.equal((await submit(randomUUID())).statusCode, 401)

  const retryId = await seed()
  const failing = new VerifyOtp(store, secrets, { issue: async () => { throw Error('issuer unavailable') } })
  await assert.rejects(failing.execute(retryId, code), /issuer unavailable/)
  assert.equal((await submit(retryId)).statusCode, 200)
  console.log('OTP and device registration passed, including permission updates and account isolation.')
} finally {
  try {
    await pool.query('DELETE FROM public.otp_challenges WHERE email=$1', [email])
    await pool.query('DELETE FROM public.users WHERE email=$1', [email])
  } finally {
    await app.close()
    await pool.end()
  }
}
