import { type GoogleSession, GoogleSignInError } from './users-api';

export function signInWithGoogle(): Promise<GoogleSession | null> {
  return Promise.reject(
    new GoogleSignInError(
      'Google sign-in is available in the iOS and Android app.',
    ),
  );
}
