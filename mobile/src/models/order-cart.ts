import type { PendingOrder } from '@/models/orders';
import type { Product } from '@/models/restaurants';
import type { Address } from '@/models/users';

export type RestaurantCarts = Record<string, Record<string, number>>;
export type OrderCart = { carts: RestaurantCarts; pending: PendingOrder[] };
export type CartGroup = {
  id: string;
  name: string;
  items: { product: Product; quantity: number }[];
  subtotalCents: number;
  deliveryFeeCents: number;
};

export function queueOrders(
  current: OrderCart,
  groups: CartGroup[],
  customerName: string,
  address: Address,
  newKey: () => string,
) {
  const carts = { ...current.carts };
  const orders: PendingOrder[] = [];
  for (const group of groups) {
    if (!carts[group.id]) continue;
    if (group.items.some(({ quantity }) => quantity > 1000)) {
      throw new Error(
        `Ajuste as quantidades de ${group.name}. O limite é de 1.000 unidades por item.`,
      );
    }
    orders.push({
      key: newKey(),
      restaurantName: group.name,
      body: {
        restaurant_id: group.id,
        customer_name: customerName,
        delivery: {
          street: address.street,
          street_number: address.streetNumber,
          neighborhood: address.neighborhood,
          city: address.city,
          state: address.state,
          postal_code: address.postalCode.replace('-', ''),
          fee_cents: group.deliveryFeeCents,
        },
        items: group.items.map(({ product, quantity }) => ({
          name: product.name,
          quantity,
          unit_price_cents: product.priceCents,
        })),
      },
    });
    delete carts[group.id];
  }
  return { carts, pending: [...current.pending, ...orders] };
}

export function acknowledgeOrder(current: OrderCart, key: string): OrderCart {
  return {
    ...current,
    pending: current.pending.filter((order) => order.key !== key),
  };
}
