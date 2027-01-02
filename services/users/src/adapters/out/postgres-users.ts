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
      `INSERT INTO public.users (provider, provider_subject, email, name, image_url)
       VALUES ('google', $1, $2, $3, $4)
       ON CONFLICT (provider, provider_subject) DO UPDATE
       SET email = EXCLUDED.email, name = EXCLUDED.name,
           image_url = EXCLUDED.image_url, updated_at = now()
       RETURNING id, email, name`,
      [identity.subject, identity.email, identity.name, identity.imageUrl]
    )

    const user = result.rows[0]
    if (!user) throw new Error('User upsert returned no rows')

    return user
  }
}
