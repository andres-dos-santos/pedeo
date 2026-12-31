export class InvalidOtpEmail extends Error {}

export function otpEmail(value: string): string {
  // Support conventional ASCII dot-atom addresses, without whitespace or quoted local parts.
  const parts = value.split('@')
  if (value.length > 254 || parts.length !== 2) throw new InvalidOtpEmail()

  const [local, domain] = parts
  const atom = /^[A-Za-z0-9!#$%&'*+\-/=?^_`{|}~]+$/

  if (local.length > 64 || !local.split('.').every((part) => atom.test(part))) {
    throw new InvalidOtpEmail()
  }

  const labels = domain.split('.')
  const label = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/
  if (labels.length < 2 || !labels.every((part) => label.test(part))) {
    throw new InvalidOtpEmail()
  }

  // Domain names are case-insensitive; preserve the local part.
  return `${local}@${domain.toLowerCase()}`
}
