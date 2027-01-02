import assert from 'node:assert/strict'
import test from 'node:test'
import { type StoreRepository, Stores } from '../src/application/stores.ts'
import { InvalidMenuItem } from '../src/domain/menu.ts'
import { InvalidStore } from '../src/domain/store.ts'

const address = {
  street: ' Rua das Flores ',
  streetNumber: ' 12A ',
  neighborhood: ' Centro ',
  city: ' São Paulo ',
  state: 'sp',
  postalCode: '01001-000'
}
const normalized = {
  street: 'Rua das Flores',
  streetNumber: '12A',
  addressComplement: null,
  neighborhood: 'Centro',
  city: 'São Paulo',
  state: 'SP',
  postalCode: '01001000'
}

test('creates a store with the creator, normalized address and fixed fee', async () => {
  const stores = new Stores({
    async create(creatorId, details) {
      assert.equal(creatorId, 'creator')
      return { id: 'store', ...details }
    },
    async findById() {
      return null
    },
    async list() {
      return []
    },
    async createGroup() {
      assert.fail('unexpected group write')
    },
    async createProduct() {
      assert.fail('unexpected product write')
    }
  })
  for (const fee of [undefined, null, 0, 1500, 2147483647]) {
    const result = await stores.create('creator', {
      name: ' Loja ',
      address,
      deliveryFeeCents: fee
    })
    assert.deepEqual(result, {
      id: 'store',
      name: 'Loja',
      address: normalized,
      deliveryFeeCents: fee ?? null
    })
  }
})

test('invalid store or menu input prevents persistence', async () => {
  const repo: StoreRepository = {
    async create() {
      assert.fail('invalid store reached repository')
    },
    async findById() {
      return null
    },
    async list() {
      return []
    },
    async createGroup() {
      assert.fail('invalid group reached repository')
    },
    async createProduct() {
      assert.fail('invalid product reached repository')
    }
  }
  const stores = new Stores(repo)
  const input = { name: 'Loja', address }
  for (const field of Object.keys(address)) {
    await assert.rejects(
      stores.create('creator', { ...input, address: { ...address, [field]: ' ' } }),
      InvalidStore
    )
  }
  for (const bad of [
    { name: '  ' },
    { name: 'Loja\0' },
    { address: { ...address, state: 'SPP' } },
    { address: { ...address, postalCode: '01-001000' } },
    ...[-1, 0.5, 2147483648].map((deliveryFeeCents) => ({ deliveryFeeCents }))
  ]) {
    await assert.rejects(stores.create('creator', { ...input, ...bad }), InvalidStore)
  }

  for (const group of [
    { name: '  ', position: 1 },
    { name: 'Bebidas', position: 0 }
  ]) {
    await assert.rejects(stores.createGroup('owner', 'store', group), InvalidMenuItem)
  }
  for (const product of [
    { name: ' ', priceCents: 0 },
    { name: 'x'.repeat(161), priceCents: 1 },
    { name: 'Café', description: 'x\0', priceCents: 1 },
    ...[-1, 1.5, 100_000_001].map((priceCents) => ({ name: 'Café', priceCents }))
  ]) {
    await assert.rejects(stores.createProduct('owner', 'store', 'group', product), InvalidMenuItem)
  }
})
