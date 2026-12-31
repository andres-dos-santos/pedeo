import { runOutboxWorker } from './src/adapters/in/outbox-worker.ts'
import { databaseConfig, openDatabase } from './src/adapters/out/postgres.ts'
import { PostgresRelayStore } from './src/adapters/out/postgres-relay-store.ts'
import { RabbitMqPublisher, rabbitmqConfig } from './src/adapters/out/rabbitmq-publisher.ts'
import { RelayUserOutbox } from './src/application/relay-user-outbox.ts'

const shutdown = new AbortController()
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => shutdown.abort())
}

const publisher = new RabbitMqPublisher(rabbitmqConfig(process.env))
const pool = await openDatabase(databaseConfig(process.env))
const relay = new RelayUserOutbox(new PostgresRelayStore(pool), publisher)

try {
  await runOutboxWorker(relay, shutdown.signal)
} finally {
  await publisher.close()
  await pool.end()
}
