import {
  createCipheriv,
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual
} from 'node:crypto'
import type { OtpSecrets } from '../../application/request-otp.ts'
import type { OtpContext } from '../../domain/otp-challenge.ts'

type OtpKeys = { hashKey: Buffer; deliveryKey: Buffer }

export function otpConfig(env: NodeJS.ProcessEnv): OtpKeys | undefined {
  const { OTP_HASH_KEY, OTP_DELIVERY_KEY } = env
  if (!OTP_HASH_KEY || !OTP_DELIVERY_KEY) return undefined

  if (!/^[a-f0-9]{64}$/i.test(OTP_HASH_KEY) || !/^[a-f0-9]{64}$/i.test(OTP_DELIVERY_KEY)) {
    throw new Error('OTP keys must each contain 32 random bytes encoded as 64 hex characters')
  }

  const hashKey = Buffer.from(OTP_HASH_KEY, 'hex')
  const deliveryKey = Buffer.from(OTP_DELIVERY_KEY, 'hex')
  if (hashKey.equals(deliveryKey)) throw new Error('OTP hash and delivery keys must be distinct')

  return { hashKey, deliveryKey }
}

// Keep the authentication digest separate from the reversible delivery ciphertext.
export function hashOtpCode(
  hashKey: Buffer,
  context: Pick<OtpContext, 'challengeId' | 'email'>,
  code: string
) {
  return createHmac('sha256', hashKey)
    .update(JSON.stringify(['pedeo.otp.verify.v1', context.challengeId, context.email, code]))
    .digest('hex')
}

export function otpDeliveryAad(context: OtpContext) {
  return Buffer.from(
    JSON.stringify([
      'pedeo.otp.delivery.v1',
      context.challengeId,
      context.email,
      context.expiresAt
    ]),
    'utf8'
  )
}

export class CryptoOtpSecrets implements OtpSecrets {
  private readonly keys: OtpKeys

  constructor(keys: OtpKeys) {
    if (
      keys.hashKey.length !== 32 ||
      keys.deliveryKey.length !== 32 ||
      keys.hashKey.equals(keys.deliveryKey)
    ) {
      throw new Error('OTP requires distinct 32-byte keys')
    }
    this.keys = keys
  }

  newId() {
    return randomUUID()
  }

  matches(challengeId: string, email: string, code: string, storedHash: string) {
    const digest = hashOtpCode(this.keys.hashKey, { challengeId, email }, code)
    return timingSafeEqual(Buffer.from(digest, 'hex'), Buffer.from(storedHash, 'hex'))
  }

  protect(context: OtpContext) {
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0')
    const codeHash = hashOtpCode(this.keys.hashKey, context, code)

    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', this.keys.deliveryKey, iv, { authTagLength: 16 })
    cipher.setAAD(otpDeliveryAad(context))
    const ciphertext = Buffer.concat([cipher.update(code, 'utf8'), cipher.final()])

    return {
      codeHash,
      delivery: {
        algorithm: 'A256GCM' as const,
        iv: iv.toString('base64'),
        ciphertext: ciphertext.toString('base64'),
        tag: cipher.getAuthTag().toString('base64')
      }
    }
  }
}
