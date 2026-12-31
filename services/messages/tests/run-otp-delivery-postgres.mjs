import { databaseConfig, openDatabase } from '../dist/src/adapters/out/postgres.js'
import { verifyDelivery } from './otp-delivery-postgres.mjs'

if (process.env.PEDEO_DISPOSABLE_DB !== '1' || process.env.PGDATABASE !== 'pedeo_messages') {
  throw new Error('Only run on a disposable Messages integration database')
}
const pool = await openDatabase(databaseConfig(process.env))
try {
  await verifyDelivery(pool)
} finally {
  await pool.end()
}
