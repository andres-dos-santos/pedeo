import Fastify from 'fastify'

const app = Fastify({ logger: true })
const port = Number(process.env.PORT ?? 8080)

app.get('/health', async () => ({ service: 'messages', status: 'ok' }))

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    await app.close()
  })
}

await app.listen({ host: '0.0.0.0', port })
