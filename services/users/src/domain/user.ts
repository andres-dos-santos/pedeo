export type GoogleIdentity = {
  subject: string
  email: string
  name: string | null
  imageUrl: string | null
}

export type User = {
  id: string
  email: string
  name: string | null
}
