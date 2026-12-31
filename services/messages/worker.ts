import { runOtpDeliveryWorker } from './src/adapters/in/otp-delivery-worker.ts'
import { otpDecryptor, otpDeliveryKey } from './src/adapters/out/otp-decryption.ts'
import { databaseConfig, openDatabase } from './src/adapters/out/postgres.ts'
import { otpDeliveryStore } from './src/adapters/out/postgres-otp-delivery.ts'
import { resendConfig, resendOtpSender } from './src/adapters/out/resend.ts'
import { deliverOtpEmail } from './src/application/deliver-otp-email.ts'

const config = resendConfig(process.env)

if (!config) {
  console.info('OTP email delivery disabled: configure RESEND_API_KEY and RESEND_FROM_EMAIL')
} else {
  const key = otpDeliveryKey(process.env.OTP_DELIVERY_KEY)
  const shutdown = new AbortController()
  const stop = () => shutdown.abort()
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  const pool = await openDatabase(databaseConfig(process.env))

  try {
    await runOtpDeliveryWorker(
      otpDeliveryStore(pool),
      deliverOtpEmail(otpDecryptor(key), resendOtpSender(config), shutdown.signal),
      shutdown.signal
    )
  } finally {
    await pool.end()
    key.fill(0)
  }
}
