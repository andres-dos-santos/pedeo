import { buildApp } from './src/adapters/in/http.ts'
import { runConsumer } from './src/adapters/in/orders.ts'
import { runOtpConsumer } from './src/adapters/in/otp.ts'
import { notificationStore } from './src/adapters/out/notifications.ts'
import { otpEmailStore } from './src/adapters/out/otp-email-jobs.ts'
import { databaseConfig, openDatabase } from './src/adapters/out/postgres.ts'

const {
  RABBITMQ_HOST: hostname,
  RABBITMQ_DEFAULT_USER: username,
  RABBITMQ_DEFAULT_PASS: password
} = process.env
if (!hostname || !username || !password) throw new Error('Missing RabbitMQ configuration')
const app = await buildApp(process.env.APP_ENV, true)
const pool = await openDatabase(databaseConfig(process.env))
const shutdown = new AbortController()
const broker = { hostname, username, password, heartbeat: 10 }
const orderConsumer = runConsumer(broker, notificationStore(pool), shutdown.signal)
const otpConsumer = runOtpConsumer(broker, otpEmailStore(pool), shutdown.signal)
app.addHook('onClose', async () => {
  shutdown.abort()
  try {
    await Promise.all([orderConsumer, otpConsumer])
  } finally {
    await pool.end()
  }
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    await app.close()
  })
}

try {
  await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT ?? 8080) })
} catch (error) {
  await app.close()
  throw error
}
