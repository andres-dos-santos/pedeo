import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { z } from 'zod';

import type { Address } from '@/models/users';
import { get } from '@/services';

export type AddressDetails = Omit<Address, 'streetNumber'>;

const lookupResponse = z.union([
  z.object({ erro: z.union([z.literal(true), z.literal('true')]) }),
  z.object({
    cep: z.string(),
    logradouro: z.string().trim().optional(),
    bairro: z.string().trim().optional(),
    localidade: z.string().trim().min(1),
    uf: z.string().length(2),
  }),
]);

export function formatPostalCode(input: string) {
  const digits = input.replace(/\D/g, '').slice(0, 8);
  return digits.length > 5
    ? `${digits.slice(0, 5)}-${digits.slice(5)}`
    : digits;
}

export function isCompletePostalCode(value: string) {
  return /^\d{5}-\d{3}$/.test(value);
}

export function isStreetNumber(value: unknown): value is string {
  return (
    typeof value === 'string' && /^(?:\d+(?:[ -]?[a-z])?|s\/n)$/i.test(value)
  );
}

const savedAddress = z.object({
  postalCode: z.string().refine(isCompletePostalCode),
  streetNumber: z.string().refine(isStreetNumber).optional(),
  street: z.string().optional(),
  neighborhood: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
});

export function isDeliveryAddress(
  value: z.infer<typeof savedAddress> | null | undefined,
): value is Address {
  return !!(
    value?.streetNumber &&
    value.street?.trim() &&
    value.neighborhood?.trim() &&
    value.city?.trim() &&
    value.state &&
    /^[A-Z]{2}$/.test(value.state)
  );
}

export async function lookupPostalCode(postalCode: string) {
  if (!isCompletePostalCode(postalCode)) throw new Error('CEP incompleto.');
  const digits = postalCode.replace('-', '');
  const data = lookupResponse.parse(
    await get(`https://viacep.com.br/ws/${digits}/json/`),
  );
  if ('erro' in data) return null;
  if (data.cep !== postalCode)
    throw new Error('O endereço retornado é de outro CEP.');
  return {
    street: data.logradouro,
    neighborhood: data.bairro,
    city: data.localidade,
    state: data.uf,
  };
}

export async function readSavedAddress(
  userId: string,
): Promise<z.infer<typeof savedAddress> | null> {
  const key = `pedeo.postal-code.${userId}`;
  const value =
    Platform.OS === 'web'
      ? localStorage.getItem(key)
      : await SecureStore.getItemAsync(key);
  if (!value) return null;
  if (isCompletePostalCode(value)) return { postalCode: value };
  try {
    const result = savedAddress.safeParse(JSON.parse(value));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export async function readPostalCode(userId: string) {
  return (await readSavedAddress(userId))?.postalCode ?? null;
}

export async function savePostalCode(
  userId: string,
  postalCode: string,
  streetNumber?: string,
) {
  const value =
    streetNumber === undefined
      ? postalCode
      : JSON.stringify({ postalCode, streetNumber });
  await writeAddress(userId, value);
}

export function saveCheckoutAddress(userId: string, address: Address) {
  return writeAddress(userId, JSON.stringify(address));
}

async function writeAddress(userId: string, value: string) {
  const key = `pedeo.postal-code.${userId}`;
  if (Platform.OS === 'web') {
    localStorage.setItem(key, value);
  } else {
    await SecureStore.setItemAsync(key, value, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  }
}
