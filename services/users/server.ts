import { buildApp } from './src/adapters/in/http.ts'

const app = await buildApp(process.env.APP_ENV, true)
const port = Number(process.env.PORT ?? 8080)

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    await app.close()
  })
}

await app.listen({ host: '0.0.0.0', port })
