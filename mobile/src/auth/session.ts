import { createContext, useContext } from 'react';

import type { AuthSession } from '@/models/users';

export type GoogleAuthSession = AuthSession & {
  user: { photoUrl: string | null };
};

export type Session =
  | { kind: 'demo'; user: { email: string } }
  | ({ kind: 'email' } & AuthSession)
  | ({ kind: 'google' } & GoogleAuthSession);

export const SessionContext = createContext<{
  session: Session | null;
  setSession: (session: Session | null) => Promise<void>;
} | null>(null);

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error('Missing SessionContext provider');
  return context;
}
