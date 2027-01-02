export type Address = {
  street: string
  streetNumber: string
  addressComplement?: string | null
  neighborhood: string
  city: string
  state: string
  postalCode: string
}

export type StoreInput = {
  name: string
  address: Address
  deliveryFeeCents?: number | null
}

export type StoreDetails = {
  name: string
  address: Required<Address>
  deliveryFeeCents: number | null
}

export type Store = StoreDetails & { id: string }

export class InvalidStore extends Error {}

export function storeDetails(input: StoreInput): StoreDetails {
  const name = input.name.trim()
  const address = {
    street: input.address.street.trim(),
    streetNumber: input.address.streetNumber.trim(),
    addressComplement: input.address.addressComplement?.trim() || null,
    neighborhood: input.address.neighborhood.trim(),
    city: input.address.city.trim(),
    state: input.address.state.trim().toUpperCase(),
    postalCode: input.address.postalCode.trim()
  }
  const fee = input.deliveryFeeCents ?? null

  if (
    !name ||
    !address.street ||
    !address.streetNumber ||
    !address.neighborhood ||
    !address.city ||
    !/^[A-Z]{2}$/.test(address.state) ||
    !/^\d{5}-?\d{3}$/.test(address.postalCode) ||
    [name, ...Object.values(address)].some((value) => value?.includes('\0')) ||
    (fee !== null && (!Number.isInteger(fee) || fee < 0 || fee > 2147483647))
  )
    throw new InvalidStore()

  return {
    name,
    address: { ...address, postalCode: address.postalCode.replace('-', '') },
    deliveryFeeCents: fee
  }
}
