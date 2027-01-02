import { randomUUID } from 'expo-crypto';
import {
  createContext,
  type PropsWithChildren,
  type SetStateAction,
  useContext,
  useRef,
  useState,
} from 'react';
import { useMMKVObject } from 'react-native-mmkv';

import { useSession } from '@/auth/session';
import { Toast, type ToastHandle } from '@/components/ui/toast';
import {
  acknowledgeOrder,
  type CartGroup,
  type OrderCart,
  queueOrders,
  type RestaurantCarts,
} from '@/models/order-cart';
import { type PendingOrder, postOrder } from '@/models/orders';
import { restaurants } from '@/models/restaurants';
import type { Address } from '@/models/users';

const emptyCart: OrderCart = { carts: {}, pending: [] };

export type SetCartQuantity = (
  restaurantId: string,
  productId: string,
  quantity: SetStateAction<number>,
) => void;

export type { CartGroup } from '@/models/order-cart';

function summarizeCart(carts: RestaurantCarts) {
  const groups: CartGroup[] = [];

  for (const { id, name, sections, deliveryFeeCents } of restaurants) {
    const quantities = carts[id];
    if (!quantities) continue;

    const items: CartGroup['items'] = [];
    let subtotalCents = 0;
    for (const { products } of sections) {
      for (const product of products) {
        const quantity = quantities[product.id] ?? 0;
        if (quantity <= 0) continue;
        items.push({ product, quantity });
        subtotalCents += product.priceCents * quantity;
      }
    }
    if (items.length > 0) {
      groups.push({ id, name, items, subtotalCents, deliveryFeeCents });
    }
  }
  return { groups };
}

const CartContext = createContext<{
  carts: RestaurantCarts;
  summary: ReturnType<typeof summarizeCart>;
  removeRestaurant: (restaurantId: string) => void;
  setQuantity: SetCartQuantity;
  pending: PendingOrder[];
  attempts: Record<string, 'sending' | { message: string }>;
  confirm: (restaurantIds: string[], address: Address) => void;
  retry: (order: PendingOrder) => void;
} | null>(null);

export function CartProvider({ children }: PropsWithChildren) {
  const { session } = useSession();
  const account = session && session.kind !== 'demo' ? session : null;
  const [stored = emptyCart, setStored] = useMMKVObject<OrderCart>(
    `pedeo.order-cart.v1.${account?.user.id ?? 'demo'}`,
  );
  const { carts, pending } = stored;
  const inFlight = useRef(new Set<string>());
  const [attempts, setAttempts] = useState<
    Record<string, 'sending' | { message: string }>
  >({});
  const toast = useRef<ToastHandle>(null);

  async function send(order: PendingOrder) {
    if (!account || inFlight.current.has(order.key)) return;
    inFlight.current.add(order.key);
    setAttempts((current) => ({ ...current, [order.key]: 'sending' }));
    try {
      await postOrder(order, account.accessToken);
      setStored((current = emptyCart) => acknowledgeOrder(current, order.key));
      setAttempts((current) => {
        const next = { ...current };
        delete next[order.key];
        return next;
      });
      toast.current?.show(`Pedido de ${order.restaurantName} recebido.`);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Tente novamente.';
      setAttempts((current) => ({ ...current, [order.key]: { message } }));
    } finally {
      inFlight.current.delete(order.key);
    }
  }

  function confirm(restaurantIds: string[], address: Address) {
    if (!account) throw new Error('Entre na sua conta para enviar o pedido.');
    const name = account.user.name?.trim() || account.user.email.split('@')[0];
    const customerName = Array.from(name).slice(0, 120).join('');
    let queued: PendingOrder[] = [];
    // One synchronous MMKV write moves the reviewed carts into the retry queue.
    setStored((current = emptyCart) => {
      const groups = summarizeCart(current.carts).groups.filter((group) =>
        restaurantIds.includes(group.id),
      );
      const next = queueOrders(
        current,
        groups,
        customerName,
        address,
        randomUUID,
      );
      queued = next.pending.slice(current.pending.length);
      return next;
    });
    for (const order of queued) void send(order);
  }

  function setQuantity(
    restaurantId: string,
    productId: string,
    value: SetStateAction<number>,
  ) {
    setStored((current = emptyCart) => {
      const items = { ...current.carts[restaurantId] };
      const quantity =
        typeof value === 'function' ? value(items[productId] ?? 0) : value;
      if (quantity > 0) {
        items[productId] = quantity;
        return {
          ...current,
          carts: { ...current.carts, [restaurantId]: items },
        };
      }
      delete items[productId];
      const next = { ...current.carts, [restaurantId]: items };
      if (Object.keys(items).length === 0) delete next[restaurantId];
      return { ...current, carts: next };
    });
  }

  function removeRestaurant(restaurantId: string) {
    setStored((current = emptyCart) => {
      const remaining = { ...current.carts };
      delete remaining[restaurantId];
      return { ...current, carts: remaining };
    });
  }

  return (
    <CartContext.Provider
      value={{
        carts,
        pending,
        attempts,
        confirm,
        retry: send,
        setQuantity,
        removeRestaurant,
        summary: summarizeCart(carts),
      }}
    >
      {children}
      <Toast ref={toast} />
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('Missing CartProvider');

  return context;
}
