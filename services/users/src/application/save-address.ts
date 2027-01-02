import { type Address, normalizeAddress } from '../domain/address.ts'
import { InvalidSession, type SessionVerifier } from './session.ts'

export class AddressConflict extends Error {}

export interface AddressStore {
  save(userId: string, id: string, address: Address): Promise<void>
}

export class SaveAddress {
  private readonly sessions: SessionVerifier
  private readonly addresses: AddressStore

  constructor(sessions: SessionVerifier, addresses: AddressStore) {
    this.sessions = sessions
    this.addresses = addresses
  }

  async execute(token: string, id: string, input: Address) {
    const userId = await this.sessions.verify(token)
    if (!userId) throw new InvalidSession()

    await this.addresses.save(userId, id, normalizeAddress(input))
    return { id }
  }
}
