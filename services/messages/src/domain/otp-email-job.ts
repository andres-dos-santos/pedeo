export type EncryptedOtpDelivery = {
  algorithm: 'A256GCM'
  iv: string
  ciphertext: string
  tag: string
}

export type OtpEmailJob = {
  eventId: string
  challengeId: string
  email: string
  occurredAt: Date
  expiresAt: Date
  delivery: EncryptedOtpDelivery
}
