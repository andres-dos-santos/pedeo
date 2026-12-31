export const otpLifetimeMs = 5 * 60 * 1000
export const otpMaxAttempts = 5

export type OtpChallenge = {
  id: string
  email: string
  codeHash: string
  createdAt: Date
  expiresAt: Date
  attempts: 0
  usedAt: null
}

export type OtpContext = {
  challengeId: string
  email: string
  expiresAt: string
}

export type EncryptedOtp = {
  algorithm: 'A256GCM'
  iv: string
  ciphertext: string
  tag: string
}
