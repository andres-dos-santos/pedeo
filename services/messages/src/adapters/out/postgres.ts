import { Pool } from 'pg'

export function databaseConfig(env: NodeJS.ProcessEnv) {
  for (const key of ['PGHOST', 'PGPORT', 'PGDATABASE', 'PGUSER', 'PGPASSWORD']) {
    if (!env[key]) throw new Error(`Missing ${key}`)
  }

  const port = Number(env.PGPORT)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PGPORT')

  return {
    host: env.PGHOST,
    port,
    database: env.PGDATABASE,
    user: env.PGUSER,
    password: env.PGPASSWORD,
    max: 10,
    connectionTimeoutMillis: 5000,
    query_timeout: 5000,
    idleTimeoutMillis: 30000
  }
}

export async function openDatabase(
  config: ReturnType<typeof databaseConfig>,
  createPool = (options: typeof config) => new Pool(options)
) {
  const pool = createPool(config)
  pool.on('error', () => console.error('PostgreSQL idle connection lost'))
  try {
    await pool.query('SELECT 1')
    return pool
  } catch {
    await pool.end()
    throw new Error('PostgreSQL startup check failed')
  }
}
