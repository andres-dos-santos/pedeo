import { createDecipheriv } from 'node:crypto'
import type { OtpEmailJob } from '../../domain/otp-email-job.ts'

export function otpDeliveryKey(value: string | undefined): Buffer {
  if (!value || !/^[a-fA-F0-9]{64}$/.test(value) || value.length !== 64) {
    throw new Error('OTP_DELIVERY_KEY must contain 32 bytes encoded as 64 hex characters')
  }
  return Buffer.from(value, 'hex')
}

function decode(value: string, bytes: number): Buffer {
  const buffer = Buffer.from(value, 'base64')
  if (buffer.length !== bytes || buffer.toString('base64') !== value) {
    throw new Error('Invalid OTP envelope')
  }
  return buffer
}

export function otpDecryptor(key: Buffer) {
  if (key.length !== 32) throw new Error('Invalid OTP delivery key')

  return (job: OtpEmailJob): string => {
    try {
      if (job.delivery.algorithm !== 'A256GCM') throw new Error('Invalid algorithm')
      const decipher = createDecipheriv('aes-256-gcm', key, decode(job.delivery.iv, 12), {
        authTagLength: 16
      })
      // Match the public Users event contract; no dependency on the Users implementation or hash key.
      decipher.setAAD(
        Buffer.from(
          JSON.stringify([
            'pedeo.otp.delivery.v1',
            job.challengeId,
            job.email,
            job.expiresAt.toISOString()
          ]),
          'utf8'
        )
      )
      decipher.setAuthTag(decode(job.delivery.tag, 16))
      const plaintext = Buffer.concat([
        decipher.update(decode(job.delivery.ciphertext, 6)),
        decipher.final()
      ])

      try {
        const code = plaintext.toString('utf8')
        if (code.length !== 6 || !/^[0-9]{6}$/.test(code)) throw new Error('Invalid OTP code')
        return code
      } finally {
        plaintext.fill(0)
      }
    } catch {
      // Never expose the envelope, recipient or decrypted value through error messages.
      throw new Error('Invalid OTP delivery')
    }
  }
}
