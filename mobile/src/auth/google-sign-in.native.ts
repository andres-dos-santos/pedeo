import Constants from 'expo-constants';
import { Platform } from 'react-native';

import {
  exchangeGoogleIdToken,
  type GoogleSession,
  GoogleSignInError,
} from './users-api';

function getUsersApiUrl(): URL {
  const localHost = Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1';
  const configuredUrl = process.env.EXPO_PUBLIC_USERS_API_URL?.trim();
  const apiUrl = configuredUrl || (__DEV__ ? `http://${localHost}:8082` : '');
  const configError =
    'Configure EXPO_PUBLIC_USERS_API_URL with the Users API URL.';

  let url: URL;
  try {
    url = new URL(apiUrl);
  } catch {
    throw new GoogleSignInError(configError);
  }

  if (!url.hostname || (url.protocol !== 'https:' && (!__DEV__ || url.protocol !== 'http:'))) {
    throw new GoogleSignInError(configError);
  }
  return url;
}

export async function signInWithGoogle(): Promise<GoogleSession | null> {
  if (Constants.expoGoConfig) {
    throw new GoogleSignInError(
      'Open Pedeo in a development build to sign in with Google.',
    );
  }

  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  if (!webClientId || (Platform.OS === 'ios' && !iosClientId)) {
    throw new GoogleSignInError(
      'Configure the Google OAuth client IDs for this app to sign in.',
    );
  }

  const usersApiUrl = getUsersApiUrl();
  const {
    GoogleOneTapSignIn,
    isErrorWithCode,
    isSuccessResponse,
    statusCodes,
  } = await import('react-native-nitro-google-signin');

  let idToken: string | null;
  try {
    GoogleOneTapSignIn.configure({ webClientId, iosClientId });
    await GoogleOneTapSignIn.checkPlayServices();
    const response = await GoogleOneTapSignIn.presentExplicitSignIn();
    if (response.type === 'cancelled') return null;
    idToken = isSuccessResponse(response) ? response.data.idToken : null;
  } catch (error) {
    if (isErrorWithCode(error) && error.code === statusCodes.SIGN_IN_CANCELLED)
      return null;
    throw error;
  }

  if (!idToken)
    throw new GoogleSignInError(
      'Google did not return a sign-in credential. Try again.',
    );
  return exchangeGoogleIdToken(usersApiUrl, idToken);
}
