export type Address = {
  street: string
  streetNumber: string
  addressComplement?: string | null
  neighborhood: string
  city: string
  state: string
  postalCode: string
}

export class InvalidAddress extends Error {}

export function normalizeAddress(input: Address): Address {
  const street = input.street.trim()
  const streetNumber = input.streetNumber.trim()
  const neighborhood = input.neighborhood.trim()
  const city = input.city.trim()
  const state = input.state.trim().toUpperCase()
  const postalCode = input.postalCode.trim()

  if (
    !street ||
    !streetNumber ||
    !neighborhood ||
    !city ||
    !/^[A-Z]{2}$/.test(state) ||
    !/^\d{5}-?\d{3}$/.test(postalCode)
  ) {
    throw new InvalidAddress()
  }

  return {
    street,
    streetNumber,
    neighborhood,
    city,
    state,
    addressComplement: input.addressComplement?.trim() || null,
    postalCode: postalCode.replace('-', '')
  }
}
