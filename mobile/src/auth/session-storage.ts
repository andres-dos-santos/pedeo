import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { z } from 'zod';

import type { Session } from '@/auth/session';
import { authSessionSchema } from '@/models/users';

const key = 'pedeo.session.v1';
const storedSession = z.discriminatedUnion('kind', [
  authSessionSchema.extend({ kind: z.literal('email') }),
  authSessionSchema.extend({
    kind: z.literal('google'),
    user: authSessionSchema.shape.user.extend({
      photoUrl: z.string().nullable().default(null),
    }),
  }),
]);

export async function restoreSession(): Promise<Session | null> {
  if (Platform.OS === 'web') return null;
  const raw = await SecureStore.getItemAsync(key);
  if (raw === null) return null;
  try {
    const session = storedSession.parse(JSON.parse(raw));
    if (session.expiresAt > Date.now()) return session;
  } catch {
    // Discard records that no longer match the session format.
  }
  await SecureStore.deleteItemAsync(key);
  return null;
}

export async function persistSession(session: Session | null) {
  if (Platform.OS === 'web') return;
  if (!session || session.kind === 'demo') {
    await SecureStore.deleteItemAsync(key);
    return;
  }
  await SecureStore.setItemAsync(key, JSON.stringify(session), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}
