import type { Pool } from 'pg'
import type { GoogleUserRepository } from '../../application/sign-in-with-google.ts'
import type { GoogleIdentity, User } from '../../domain/user.ts'

export class PostgresGoogleUsers implements GoogleUserRepository {
  private readonly pool: Pick<Pool, 'query'>

  constructor(pool: Pick<Pool, 'query'>) {
    this.pool = pool
  }

  async findOrCreate(identity: GoogleIdentity): Promise<User> {
    const result = await this.pool.query<User>(
      `INSERT INTO users (google_subject, email, name)
       VALUES ($1, $2, $3)
       ON CONFLICT (google_subject) DO UPDATE
       SET email = EXCLUDED.email, name = EXCLUDED.name, updated_at = now()
       RETURNING id, email, name`,
      [identity.subject, identity.email, identity.name]
    )

    const user = result.rows[0]
    if (!user) throw new Error('User upsert returned no rows')

    return user
  }
}
