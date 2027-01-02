import { z } from 'zod';

import { HttpError, post, put } from '@/services';
import { apiUrl } from '@/services/api-url';

export { HttpError as AuthError };

const sessionData = z.object({
  user: z.object({
    id: z.uuid(),
    email: z.string().min(1),
    name: z.string().nullable(),
  }),
  accessToken: z.string().min(1),
  tokenType: z.literal('Bearer'),
  expiresIn: z.number().int().positive(),
});

const sessionResponse = z.object({
  data: sessionData,
  error: z.null(),
});

export const authSessionSchema = sessionData.omit({ expiresIn: true }).extend({
  expiresAt: z.number().int().positive(),
});

export type AuthSession = z.infer<typeof authSessionSchema>;

export type DeviceRegistration = {
  installationId: string;
  platform: 'android' | 'ios';
  brand: string | null;
  model: string | null;
  osVersion: string | null;
  appVersion: string | null;
  notificationPermission: 'granted' | 'denied';
  notificationToken: string | null;
};

export type Address = {
  street: string;
  streetNumber: string;
  neighborhood: string;
  city: string;
  state: string;
  postalCode: string;
};

const addressResponse = z.object({
  data: z.object({ id: z.uuid() }),
  error: z.null(),
});

const challengeResponse = z.object({
  data: z.object({
    status: z.literal('accepted'),
    challengeId: z.uuid(),
    expiresAt: z.iso.datetime(),
  }),
  error: z.null(),
});

function usersEndpoint(path: string): string {
  return apiUrl(
    process.env.EXPO_PUBLIC_USERS_API_URL,
    'EXPO_PUBLIC_USERS_API_URL',
    8082,
    path,
  );
}

function parseResponse<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success)
    throw new HttpError('O Pedeo retornou uma resposta inválida.');
  return result.data;
}

export class UsersModel {
  async saveAddress(accessToken: string, id: string, address: Address) {
    const response = await put(usersEndpoint(`/addresses/${id}`), address, {
      headers: { Authorization: `Bearer ${accessToken}` },
      errors: {
        400: 'Confira os dados do endereço antes de confirmar.',
        401: 'Sua sessão expirou. Entre novamente para salvar o endereço.',
      },
    });
    if (parseResponse(addressResponse, response).data.id !== id) {
      throw new HttpError(
        'O Pedeo retornou um endereço diferente do solicitado.',
      );
    }
  }

  async registerDevice(accessToken: string, device: DeviceRegistration) {
    await put(usersEndpoint('/devices'), device, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  }

  exchangeGoogleIdToken(idToken: string) {
    return this.authenticate(
      '/auth/google',
      { idToken },
      'O Pedeo não conseguiu confirmar seu acesso com o Google.',
    );
  }

  async requestEmailCode(email: string) {
    const response = await post(
      usersEndpoint('/auth/otp/request'),
      { email },
      { errors: { 400: 'Confira o endereço de e-mail.' } },
    );
    return parseResponse(challengeResponse, response).data;
  }

  verifyEmailCode(challengeId: string, code: string) {
    return this.authenticate(
      '/auth/otp/verify',
      { challengeId, code },
      'Código inválido ou expirado. Confira o código ou solicite outro.',
    );
  }

  private async authenticate(
    path: string,
    body: Record<string, string>,
    unauthorized: string,
  ): Promise<AuthSession> {
    const startedAt = Date.now();
    const response = await post(usersEndpoint(path), body, {
      errors: { 401: unauthorized },
    });
    const {
      data: { expiresIn, ...session },
    } = parseResponse(sessionResponse, response);
    return { ...session, expiresAt: startedAt + expiresIn * 1000 };
  }
}

export const usersModel = new UsersModel();
