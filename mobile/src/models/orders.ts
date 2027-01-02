import { z } from 'zod';

import { HttpError, post } from '@/services';
import { apiUrl } from '@/services/api-url';
import type { Address } from '@/models/users';

export type PendingOrder = {
  key: string;
  restaurantName: string;
  body: {
    restaurant_id: string;
    customer_name: string;
    delivery: Pick<Address, 'street' | 'neighborhood' | 'city' | 'state'> & {
      street_number: string;
      postal_code: string;
      fee_cents: number;
    };
    items: { name: string; quantity: number; unit_price_cents: number }[];
  };
};

const receipt = z.object({
  data: z.object({
    id: z.uuid(),
    status: z.enum([
      'received',
      'accepted',
      'preparing',
      'ready',
      'completed',
      'rejected',
      'cancelled',
    ]),
    total_cents: z.number().int().nonnegative(),
  }),
  error: z.null(),
});

export async function postOrder(order: PendingOrder, accessToken: string) {
  const response = await post(
    apiUrl(
      process.env.EXPO_PUBLIC_ORDERS_API_URL,
      'EXPO_PUBLIC_ORDERS_API_URL',
      8080,
      '/orders',
    ),
    order.body,
    {
      acceptedStatuses: [201, 200],
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Idempotency-Key': order.key,
      },
      errors: {
        401: 'Entre novamente na sua conta para enviar o pedido.',
        409: 'A API encontrou outro pedido com a mesma chave.',
      },
    },
  );
  if (!receipt.safeParse(response).success) {
    throw new HttpError('A API ainda não confirmou o pedido.');
  }
}
