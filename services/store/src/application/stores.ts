import {
  type GroupInput,
  groupDetails,
  type Product,
  type ProductGroup,
  type ProductInput,
  productDetails
} from '../domain/menu.ts'
import { type Store, type StoreDetails, type StoreInput, storeDetails } from '../domain/store.ts'

export interface StoreRepository {
  create(creatorId: string, details: StoreDetails): Promise<Store>
  list(): Promise<Store[]>
  findById(id: string): Promise<Store | null>
  createGroup(ownerId: string, storeId: string, group: GroupInput): Promise<ProductGroup | null>
  createProduct(
    ownerId: string,
    storeId: string,
    groupId: string,
    product: Required<ProductInput>
  ): Promise<Product | null>
}

export class Stores {
  private readonly repository: StoreRepository

  constructor(repository: StoreRepository) {
    this.repository = repository
  }

  async create(creatorId: string, input: StoreInput) {
    return this.repository.create(creatorId, storeDetails(input))
  }

  list() {
    return this.repository.list()
  }

  findById(id: string) {
    return this.repository.findById(id)
  }

  async createGroup(ownerId: string, storeId: string, input: GroupInput) {
    return this.repository.createGroup(ownerId, storeId, groupDetails(input))
  }

  async createProduct(ownerId: string, storeId: string, groupId: string, input: ProductInput) {
    return this.repository.createProduct(ownerId, storeId, groupId, productDetails(input))
  }
}
