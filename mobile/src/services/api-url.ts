import { Platform } from 'react-native';

import { HttpError } from '@/services';

export function apiUrl(
  configured: string | undefined,
  variable: string,
  port: number,
  path: string,
) {
  const host = Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1';
  const base = configured?.trim() || (__DEV__ ? `http://${host}:${port}` : '');
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    throw new HttpError(`Configure ${variable} com a URL da API.`);
  }
  if (
    !url.hostname ||
    (url.protocol !== 'https:' && (!__DEV__ || url.protocol !== 'http:'))
  ) {
    throw new HttpError(`Configure ${variable} com a URL da API.`);
  }
  return url.origin + url.pathname.replace(/\/+$/, '') + path;
}
