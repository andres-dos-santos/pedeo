import { Stack } from 'expo-router';
import { useState } from 'react';

import {
  type EmailChallenge,
  EmailChallengeContext,
} from '@/auth/email-challenge';

export default function UnprotectedLayout() {
  const [challenge, setChallenge] = useState<EmailChallenge | null>(null);
  return (
    <EmailChallengeContext.Provider value={{ challenge, setChallenge }}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={challenge === null}>
          <Stack.Screen name="login" />
        </Stack.Protected>
        <Stack.Protected guard={challenge !== null}>
          <Stack.Screen
            name="verify-code"
            options={{ gestureEnabled: false }}
          />
        </Stack.Protected>
      </Stack>
    </EmailChallengeContext.Provider>
  );
}
