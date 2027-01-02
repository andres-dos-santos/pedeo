import { buildApp } from './src/adapters/in/http.ts'
import { databaseConfig, openDatabase } from './src/adapters/out/postgres.ts'
import { PostgresStores } from './src/adapters/out/postgres-stores.ts'
import { sessionVerifier } from './src/adapters/out/session.ts'
import { Stores } from './src/application/stores.ts'

const verify = process.env.JWT_SECRET ? sessionVerifier(process.env.JWT_SECRET) : undefined
const pool = await openDatabase(databaseConfig(process.env))
const app = await buildApp(new Stores(new PostgresStores(pool)), verify, process.env.APP_ENV, true)
app.addHook('onClose', () => pool.end())

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => app.close())
}

try {
  await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT ?? 8080) })
} catch (error) {
  await app.close()
  throw error
}
