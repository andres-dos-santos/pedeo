export type GroupInput = { name: string; position: number }
export type ProductGroup = GroupInput & { id: string; storeId: string }
export type ProductInput = { name: string; description?: string; priceCents: number }
export type Product = Required<ProductInput> & { id: string; groupId: string }

export const maxProductPriceCents = 100_000_000
export const maxProductNameLength = 160
export const maxGroupPosition = 2_147_483_647

export class InvalidMenuItem extends Error {}

function menuName(value: string) {
  const name = value.trim()
  if (!name || name.includes('\0')) throw new InvalidMenuItem()
  return name
}

export function groupDetails({ name, position }: GroupInput): GroupInput {
  if (!Number.isInteger(position) || position < 1 || position > maxGroupPosition)
    throw new InvalidMenuItem()

  return { name: menuName(name), position }
}

export function productDetails(input: ProductInput): Required<ProductInput> {
  const name = menuName(input.name)
  const description = input.description?.trim() ?? ''
  const { priceCents } = input
  if (
    Array.from(name).length > maxProductNameLength ||
    description.includes('\0') ||
    !Number.isInteger(priceCents) ||
    priceCents < 0 ||
    priceCents > maxProductPriceCents
  )
    throw new InvalidMenuItem()

  return { name, description, priceCents }
}
