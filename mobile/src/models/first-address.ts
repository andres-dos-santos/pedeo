import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { z } from 'zod';

import {
  isCompletePostalCode,
  isStreetNumber,
  readSavedAddress,
} from '@/models/postal-code';

const storageKey = 'pedeo.first-address.v1';
const pending = z.object({
  id: z.uuid(),
  userId: z.string().nullable(),
  address: z.object({
    street: z.string().min(1),
    streetNumber: z.string().refine(isStreetNumber),
    neighborhood: z.string().min(1),
    city: z.string().min(1),
    state: z.string().length(2),
    postalCode: z.string().refine(isCompletePostalCode),
  }),
});
export type PendingAddress = z.infer<typeof pending>;
export type FirstAddress = 'locate' | 'manual' | 'done' | PendingAddress;

export async function writeFirstAddress(
  value: Exclude<FirstAddress, 'locate'>,
) {
  const raw = JSON.stringify(value);
  if (Platform.OS === 'web') localStorage.setItem(storageKey, raw);
  else
    await SecureStore.setItemAsync(storageKey, raw, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
}

export async function readFirstAddress(
  userId: string | null,
): Promise<FirstAddress> {
  const raw =
    Platform.OS === 'web'
      ? localStorage.getItem(storageKey)
      : await SecureStore.getItemAsync(storageKey);
  if (raw !== null) {
    try {
      const value: unknown = JSON.parse(raw);
      if (value === 'done' || value === 'manual') return value;
      const record = pending.safeParse(value);
      if (record.success) return record.data;
    } catch {
      // An interrupted or obsolete entry can be recovered with manual entry.
    }
    return 'manual';
  }
  if (userId && (await readSavedAddress(userId))?.streetNumber) {
    await writeFirstAddress('done');
    return 'done';
  }
  return Platform.OS === 'web' ? 'manual' : 'locate';
}
