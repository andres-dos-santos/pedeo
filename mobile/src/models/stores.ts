import { z } from 'zod';

import { get, HttpError } from '@/services';
import { apiUrl } from '@/services/api-url';

const storeSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  address: z.object({
    street: z.string(),
    streetNumber: z.string(),
    addressComplement: z.string().nullable(),
    neighborhood: z.string(),
    city: z.string(),
    state: z.string(),
    postalCode: z.string(),
  }),
  deliveryFeeCents: z.number().int().nonnegative().nullable(),
});

const listResponse = z.object({ data: z.array(storeSchema), error: z.null() });
const storeResponse = z.object({ data: storeSchema, error: z.null() });

function endpoint(path: string) {
  return apiUrl(
    process.env.EXPO_PUBLIC_STORE_API_URL,
    'EXPO_PUBLIC_STORE_API_URL',
    Number(process.env.EXPO_PUBLIC_STORE_API_PORT || 8083),
    path,
  );
}

export async function listStores() {
  const result = listResponse.safeParse(await get(endpoint('/stores')));
  if (!result.success) throw new HttpError('A lista de lojas é inválida.');
  return result.data.data;
}

export async function getStore(id: string) {
  const response = await get(endpoint(`/stores/${encodeURIComponent(id)}`), {
    errors: { 404: 'Loja não encontrada.' },
  });
  const result = storeResponse.safeParse(response);
  if (!result.success) throw new HttpError('Os dados da loja são inválidos.');
  return result.data.data;
}
