import { createContext, useContext } from 'react';

export type EmailChallenge = { challengeId: string | null; email: string };

export const EmailChallengeContext = createContext<{
  challenge: EmailChallenge | null;
  setChallenge: (challenge: EmailChallenge | null) => void;
} | null>(null);

export function useEmailChallenge() {
  const context = useContext(EmailChallengeContext);
  if (!context) throw new Error('Missing EmailChallengeContext provider');
  return context;
}
