import { buildApp } from './src/adapters/in/http.ts'
import { PedeoAccessTokenIssuer } from './src/adapters/out/access-token.ts'
import { GoogleIdTokenVerifier } from './src/adapters/out/google-identity.ts'
import { databaseConfig, openDatabase } from './src/adapters/out/postgres.ts'
import { PostgresUserOutbox } from './src/adapters/out/postgres-outbox.ts'
import { PostgresGoogleUsers } from './src/adapters/out/postgres-users.ts'
import { RequestOtp } from './src/application/request-otp.ts'
import { SignInWithGoogle } from './src/application/sign-in-with-google.ts'

const clientId = process.env.GOOGLE_CLIENT_ID?.trim()
const secret = process.env.JWT_SECRET
const verifier = clientId && secret ? new GoogleIdTokenVerifier(clientId) : undefined
const tokens = verifier && secret ? new PedeoAccessTokenIssuer(secret) : undefined

const pool = await openDatabase(databaseConfig(process.env))
const signIn =
  verifier && tokens
    ? new SignInWithGoogle(verifier, new PostgresGoogleUsers(pool), tokens)
    : undefined
const requestOtp = new RequestOtp(new PostgresUserOutbox(pool))
const app = await buildApp(process.env.APP_ENV, true, signIn, requestOtp)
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
