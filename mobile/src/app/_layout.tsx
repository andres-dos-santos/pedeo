import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';

import { DemoSession } from '@/demo-session';

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient());
  const [signedIn, setSignedIn] = useState(false);

  return (
    <QueryClientProvider client={queryClient}>
      <DemoSession.Provider value={setSignedIn}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Protected guard={signedIn}>
            <Stack.Screen name="(protected)" />
          </Stack.Protected>
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="(unprotected)" />
          </Stack.Protected>
        </Stack>
      </DemoSession.Provider>
    </QueryClientProvider>
  );
}
