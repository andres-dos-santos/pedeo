import {
  createContext,
  type Dispatch,
  type SetStateAction,
  useContext,
} from 'react';

import type { GoogleSession } from './users-api';

export type Session = { kind: 'demo' } | ({ kind: 'google' } & GoogleSession);

export const SessionContext = createContext<{
  session: Session | null;
  setSession: Dispatch<SetStateAction<Session | null>>;
} | null>(null);

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error('Missing SessionContext provider');
  return context;
}
