import type { Pool } from 'pg'
import { AddressConflict, type AddressStore } from '../../application/save-address.ts'
import { InvalidSession } from '../../application/session.ts'
import type { Address } from '../../domain/address.ts'

export class PostgresAddresses implements AddressStore {
  private readonly pool: Pick<Pool, 'query'>

  constructor(pool: Pick<Pool, 'query'>) {
    this.pool = pool
  }

  async save(userId: string, id: string, address: Address) {
    try {
      const result = await this.pool.query(
        `INSERT INTO public.addresses
           (id, user_id, street, street_number, address_complement, neighborhood, city, state, postal_code)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (id) DO UPDATE SET
           street = EXCLUDED.street, street_number = EXCLUDED.street_number,
           address_complement = EXCLUDED.address_complement, neighborhood = EXCLUDED.neighborhood,
           city = EXCLUDED.city, state = EXCLUDED.state, postal_code = EXCLUDED.postal_code
         WHERE addresses.user_id = EXCLUDED.user_id`,
        [
          id,
          userId,
          address.street,
          address.streetNumber,
          address.addressComplement,
          address.neighborhood,
          address.city,
          address.state,
          address.postalCode
        ]
      )
      if (!result.rowCount) throw new AddressConflict()
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === '23503') {
        throw new InvalidSession()
      }
      throw error
    }
  }
}
