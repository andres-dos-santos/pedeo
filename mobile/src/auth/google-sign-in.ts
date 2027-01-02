import type { GoogleAuthSession } from '@/auth/session';
import { AuthError } from '@/models/users';

export function signInWithGoogle(): Promise<GoogleAuthSession | null> {
  return Promise.reject(
    new AuthError(
      'Para entrar com o Google, use o aplicativo para iOS ou Android.',
    ),
  );
}
