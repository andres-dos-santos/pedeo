import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';

import { type Session, SessionContext } from '@/auth/session';
import { fontAssets } from '@/constants/font';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient());
  const [session, setSession] = useState<Session | null>(null);
  const [fontsLoaded, fontError] = useFonts(fontAssets);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hide();
    }
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    if (session?.kind !== 'google') return;

    const timer = setTimeout(() => {
      setSession((current) => (current === session ? null : current));
    }, Math.max(0, session.expiresAt - Date.now()));

    return () => clearTimeout(timer);
  }, [session]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <SessionContext.Provider value={{ session, setSession }}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Protected guard={session !== null}>
            <Stack.Screen name="(protected)" />
          </Stack.Protected>
          <Stack.Protected guard={session === null}>
            <Stack.Screen name="(unprotected)" />
          </Stack.Protected>
        </Stack>
      </SessionContext.Provider>
    </QueryClientProvider>
  );
}
