import { buildApp } from './src/adapters/in/http.ts'
import { PedeoAccessTokenIssuer } from './src/adapters/out/access-token.ts'
import { GoogleIdTokenVerifier } from './src/adapters/out/google-identity.ts'
import { CryptoOtpSecrets, otpConfig } from './src/adapters/out/otp-secrets.ts'
import { databaseConfig, openDatabase } from './src/adapters/out/postgres.ts'
import { PostgresAddresses } from './src/adapters/out/postgres-addresses.ts'
import { PostgresDevices } from './src/adapters/out/postgres-devices.ts'
import { PostgresOtpChallenges } from './src/adapters/out/postgres-otp-challenges.ts'
import { PostgresGoogleUsers } from './src/adapters/out/postgres-users.ts'
import { RegisterDevice } from './src/application/register-device.ts'
import { RequestOtp } from './src/application/request-otp.ts'
import { SaveAddress } from './src/application/save-address.ts'
import { SignInWithGoogle } from './src/application/sign-in-with-google.ts'
import { VerifyOtp } from './src/application/verify-otp.ts'

const clientId = process.env.GOOGLE_CLIENT_ID?.trim()
const secret = process.env.JWT_SECRET
const verifier = clientId && secret ? new GoogleIdTokenVerifier(clientId) : undefined
const tokens = secret ? new PedeoAccessTokenIssuer(secret) : undefined

const otpKeys = otpConfig(process.env)
const otpSecrets = otpKeys ? new CryptoOtpSecrets(otpKeys) : undefined

const pool = await openDatabase(databaseConfig(process.env))
const signIn =
  verifier && tokens
    ? new SignInWithGoogle(verifier, new PostgresGoogleUsers(pool), tokens)
    : undefined
const challenges = new PostgresOtpChallenges(pool)
const requestOtp = otpSecrets ? new RequestOtp(challenges, otpSecrets) : undefined
const verifyOtp = otpSecrets && tokens ? new VerifyOtp(challenges, otpSecrets, tokens) : undefined
const deviceRegistration = tokens
  ? new RegisterDevice(tokens, new PostgresDevices(pool))
  : undefined
const app = await buildApp(
  process.env.APP_ENV,
  true,
  signIn,
  requestOtp,
  verifyOtp,
  deviceRegistration,
  tokens ? new SaveAddress(tokens, new PostgresAddresses(pool)) : undefined
)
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
