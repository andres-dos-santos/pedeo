import type { Pool } from 'pg'
import type { StoreRepository } from '../../application/stores.ts'
import type { GroupInput, Product, ProductGroup, ProductInput } from '../../domain/menu.ts'
import type { Store, StoreDetails } from '../../domain/store.ts'

const selectStores = `SELECT s.id, s.name, f.fee_cents AS "deliveryFeeCents",
    json_build_object(
      'street', s.street, 'streetNumber', s.street_number, 'addressComplement', s.address_complement,
      'neighborhood', s.neighborhood, 'city', s.city, 'state', s.state, 'postalCode', s.postal_code
    ) AS address
  FROM public.stores s
  LEFT JOIN public.store_delivery_fees f ON f.store_id = s.id`

export class PostgresStores implements StoreRepository {
  private readonly db: Pick<Pool, 'query'>

  constructor(db: Pick<Pool, 'query'>) {
    this.db = db
  }

  async create(creatorId: string, details: StoreDetails): Promise<Store> {
    const { name, address, deliveryFeeCents } = details
    const { rows } = await this.db.query<{ id: string }>(
      `WITH store AS (
         INSERT INTO public.stores
           (created_by, name, street, street_number, address_complement, neighborhood, city, state, postal_code)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id
       ), fee AS (
         INSERT INTO public.store_delivery_fees (store_id, fee_cents)
         SELECT id, $10::integer FROM store WHERE $10::integer IS NOT NULL
       )
       SELECT id FROM store`,
      [
        creatorId,
        name,
        address.street,
        address.streetNumber,
        address.addressComplement,
        address.neighborhood,
        address.city,
        address.state,
        address.postalCode,
        deliveryFeeCents
      ]
    )

    return { id: rows[0].id, ...details }
  }

  async list(): Promise<Store[]> {
    const { rows } = await this.db.query<Store>(`${selectStores} ORDER BY s.name, s.id`)
    return rows
  }

  async findById(id: string): Promise<Store | null> {
    const { rows } = await this.db.query<Store>(`${selectStores} WHERE s.id = $1`, [id])
    return rows[0] ?? null
  }

  async createGroup(ownerId: string, storeId: string, group: GroupInput) {
    const { rows } = await this.db.query<ProductGroup>(
      `INSERT INTO public.product_groups (store_id, name, position)
       SELECT s.id, $3, $4 FROM public.stores s
       WHERE s.id = $1 AND s.created_by = $2
       FOR SHARE OF s
       RETURNING id, store_id AS "storeId", name, position`,
      [storeId, ownerId, group.name, group.position]
    )
    return rows[0] ?? null
  }

  async createProduct(
    ownerId: string,
    storeId: string,
    groupId: string,
    product: Required<ProductInput>
  ) {
    const { rows } = await this.db.query<Product>(
      `INSERT INTO public.products (group_id, name, description, price_cents)
       SELECT g.id, $4, $5, $6 FROM public.product_groups g
       JOIN public.stores s ON s.id = g.store_id
       WHERE g.id = $1 AND s.id = $2 AND s.created_by = $3
       FOR SHARE OF g, s
       RETURNING id, group_id AS "groupId", name, description, price_cents AS "priceCents"`,
      [groupId, storeId, ownerId, product.name, product.description, product.priceCents]
    )
    return rows[0] ?? null
  }
}
