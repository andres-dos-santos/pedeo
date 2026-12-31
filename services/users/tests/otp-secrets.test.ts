import assert from 'node:assert/strict'
import { createDecipheriv, createHmac } from 'node:crypto'
import test from 'node:test'
import { CryptoOtpSecrets, hashOtpCode, otpConfig } from '../src/adapters/out/otp-secrets.ts'
import type { EncryptedOtp, OtpContext } from '../src/domain/otp-challenge.ts'

const env = { OTP_HASH_KEY: '01'.repeat(32), OTP_DELIVERY_KEY: '02'.repeat(32) }
const keys = otpConfig(env)
assert.ok(keys)
const context = {
  challengeId: '00000000-0000-4000-8000-000000000001',
  email: 'user@example.com',
  expiresAt: '2026-12-31T12:05:00.000Z'
}

function decrypt(
  delivery: EncryptedOtp,
  associated: OtpContext,
  key: Buffer = Buffer.from(env.OTP_DELIVERY_KEY, 'hex')
) {
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(delivery.iv, 'base64'), {
    authTagLength: 16
  })
  // Independent consumer contract: authenticate the exact challenge, address and expiration.
  decipher.setAAD(
    Buffer.from(
      JSON.stringify([
        'pedeo.otp.delivery.v1',
        associated.challengeId,
        associated.email,
        associated.expiresAt
      ]),
      'utf8'
    )
  )
  decipher.setAuthTag(Buffer.from(delivery.tag, 'base64'))
  return Buffer.concat([
    decipher.update(Buffer.from(delivery.ciphertext, 'base64')),
    decipher.final()
  ]).toString('utf8')
}

test('requires independent 32-byte OTP keys and disables the route when absent', () => {
  assert.equal(otpConfig({}), undefined)
  assert.equal(otpConfig({ OTP_HASH_KEY: env.OTP_HASH_KEY }), undefined)
  assert.throws(() => otpConfig({ ...env, OTP_HASH_KEY: 'short' }), /32 random bytes/)
  assert.throws(() => otpConfig({ ...env, OTP_DELIVERY_KEY: env.OTP_HASH_KEY }), /distinct/)
  assert.throws(
    () => new CryptoOtpSecrets({ hashKey: Buffer.alloc(1), deliveryKey: Buffer.alloc(32) }),
    /32-byte/
  )
})

test('generates a six-digit OTP and stores only an HMAC digest and encrypted delivery', () => {
  const secrets = new CryptoOtpSecrets(keys)
  const protectedOtp = secrets.protect(context)
  const otp = decrypt(protectedOtp.delivery, context)
  assert.match(otp, /^\d{6}$/)
  assert.match(protectedOtp.codeHash, /^[a-f0-9]{64}$/)
  assert.equal(protectedOtp.delivery.algorithm, 'A256GCM')
  assert.equal(Buffer.from(protectedOtp.delivery.iv, 'base64').length, 12)
  assert.equal(Buffer.from(protectedOtp.delivery.tag, 'base64').length, 16)
  assert.deepEqual(Object.keys(protectedOtp).sort(), ['codeHash', 'delivery'])

  const expectedHmac = createHmac('sha256', keys.hashKey)
    .update(JSON.stringify(['pedeo.otp.verify.v1', context.challengeId, context.email, otp]))
    .digest('hex')
  assert.equal(protectedOtp.codeHash, expectedHmac)
  assert.equal(protectedOtp.codeHash, hashOtpCode(keys.hashKey, context, otp))
  assert.notEqual(
    protectedOtp.codeHash,
    hashOtpCode(keys.hashKey, { ...context, challengeId: 'another-id' }, otp)
  )
  assert.notEqual(
    protectedOtp.codeHash,
    hashOtpCode(keys.hashKey, context, otp === '000000' ? '111111' : '000000')
  )
  assert.match(secrets.newId(), /^[a-f0-9-]{36}$/)
})

test('rejects altered delivery metadata, ciphertext and the wrong decryption key', () => {
  const { delivery } = new CryptoOtpSecrets(keys).protect(context)
  assert.throws(() => decrypt(delivery, { ...context, email: 'another@example.com' }))
  assert.throws(() => decrypt(delivery, { ...context, challengeId: 'different-id' }))
  assert.throws(() => decrypt(delivery, { ...context, expiresAt: '2026-12-31T12:10:00.000Z' }))
  assert.throws(() => decrypt(delivery, context, keys.hashKey))
  const tampered = Buffer.from(delivery.ciphertext, 'base64')
  tampered[0] ^= 1
  assert.throws(() => decrypt({ ...delivery, ciphertext: tampered.toString('base64') }, context))
})
