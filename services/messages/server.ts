import { buildApp } from './src/adapters/in/http.ts'
import { databaseConfig, openDatabase } from './src/adapters/out/postgres.ts'

const app = await buildApp(process.env.APP_ENV, true)
const pool = await openDatabase(databaseConfig(process.env))
app.addHook('onClose', async () => {
  await pool.end()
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
