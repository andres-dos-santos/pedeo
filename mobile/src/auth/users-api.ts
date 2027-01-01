import { z } from 'zod';

const googleSignInResponse = z.object({
  data: z.object({
    user: z.object({
      id: z.uuid(),
      email: z.string().min(1),
      name: z.string().nullable(),
    }),
    accessToken: z.string().min(1),
    tokenType: z.literal('Bearer'),
    expiresIn: z.number().int().positive(),
  }),
  error: z.null(),
});

export type GoogleSession = Omit<
  z.infer<typeof googleSignInResponse>['data'],
  'expiresIn'
> & {
  expiresAt: number;
};

export class GoogleSignInError extends Error {}

const signInErrors: Partial<Record<number, string>> = {
  401: 'Pedeo could not verify your Google sign-in. Try again.',
  503: 'Google sign-in is temporarily unavailable. Try again later.',
};

export async function exchangeGoogleIdToken(
  usersApiUrl: URL,
  idToken: string,
): Promise<GoogleSession> {
  const apiPath = usersApiUrl.pathname.replace(/\/+$/, '');
  const endpoint = `${usersApiUrl.origin}${apiPath}/auth/google`;
  const startedAt = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
      redirect: 'error',
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new GoogleSignInError(
        signInErrors[response.status] ??
          'Pedeo could not complete Google sign-in. Try again.',
      );
    }

    const result = googleSignInResponse.safeParse(
      await response.json().catch(() => null),
    );
    if (!result.success) {
      throw new GoogleSignInError(
        'Pedeo returned an invalid sign-in response. Try again.',
      );
    }

    const { expiresIn, ...session } = result.data.data;
    return { ...session, expiresAt: startedAt + expiresIn * 1000 };
  } catch (error) {
    if (error instanceof GoogleSignInError) throw error;
    throw new GoogleSignInError(
      'Could not reach the Users API. Check your connection and try again.',
    );
  } finally {
    clearTimeout(timeout);
  }
}
