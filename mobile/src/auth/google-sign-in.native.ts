import { isRunningInExpoGo } from 'expo';
import { Platform } from 'react-native';
import type { OneTapSuccessData } from 'react-native-nitro-google-signin';

import type { GoogleAuthSession } from '@/auth/session';
import { AuthError, usersModel } from '@/models/users';

export async function signInWithGoogle(): Promise<GoogleAuthSession | null> {
  if (isRunningInExpoGo()) {
    throw new AuthError(
      'Abra a versão de desenvolvimento do Pedeo para entrar com o Google.',
    );
  }

  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  if (!webClientId || (Platform.OS === 'ios' && !iosClientId)) {
    throw new AuthError(
      'Configure os IDs de cliente OAuth do Google para habilitar o login neste aplicativo.',
    );
  }

  const {
    GoogleOneTapSignIn,
    isErrorWithCode,
    isSuccessResponse,
    statusCodes,
  } = await import('react-native-nitro-google-signin');

  let credential: OneTapSuccessData | null;
  try {
    GoogleOneTapSignIn.configure({ webClientId, iosClientId });
    await GoogleOneTapSignIn.checkPlayServices();
    const response = await GoogleOneTapSignIn.presentExplicitSignIn();
    if (response.type === 'cancelled') return null;
    credential = isSuccessResponse(response) ? response.data : null;
  } catch (error) {
    if (isErrorWithCode(error) && error.code === statusCodes.SIGN_IN_CANCELLED)
      return null;
    throw error;
  }

  if (!credential?.idToken)
    throw new AuthError(
      'O Google não retornou uma credencial de acesso. Tente novamente.',
    );
  const session = await usersModel.exchangeGoogleIdToken(credential.idToken);
  const profile = credential.user;
  return {
    ...session,
    user: {
      ...session.user,
      name: profile.name?.trim() || session.user.name,
      photoUrl: profile.photo?.trim() || null,
    },
  };
}
