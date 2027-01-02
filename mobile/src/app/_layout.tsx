import '@/global.css';

import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { SessionContext, useSession } from '@/auth/session';
import { useStoredSession } from '@/auth/use-stored-session';
import { Colors } from '@/constants/colors';
import { fontAssets } from '@/constants/font';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useFirstAddress } from '@/hooks/use-first-address';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const dark = useColorScheme() === 'dark';
  const colors = dark ? Colors.dark : Colors.light;
  const navigationTheme = {
    dark,
    fonts: DefaultTheme.fonts,
    colors: {
      primary: colors.brand,
      background: colors.background,
      card: colors.background,
      text: colors.text,
      border: colors.border,
      notification: colors.brand,
    },
  };
  const [queryClient] = useState(() => new QueryClient());
  const { session, setSession } = useStoredSession();
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const ready = (fontsLoaded || !!fontError) && session !== undefined;

  if (!ready) {
    return null;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <SessionContext.Provider value={{ session, setSession }}>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <ThemeProvider value={navigationTheme}>
            <BottomSheetModalProvider>
              <Navigation />
            </BottomSheetModalProvider>
          </ThemeProvider>
        </GestureHandlerRootView>
      </SessionContext.Provider>
    </QueryClientProvider>
  );
}

function Navigation() {
  const { session } = useSession();
  const { query, needsSetup } = useFirstAddress();

  useEffect(() => {
    if (!query.isPending) SplashScreen.hide();
  }, [query.isPending]);

  if (query.isPending) return null;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={needsSetup}>
        <Stack.Screen
          name="first-address/index"
          options={{ gestureEnabled: false }}
        />
        <Stack.Protected
          guard={query.data === 'locate' || query.data === 'manual'}
        >
          <Stack.Screen name="first-address/street-number" />
        </Stack.Protected>
      </Stack.Protected>
      <Stack.Protected guard={!needsSetup && session !== null}>
        <Stack.Screen name="(protected)" options={{ gestureEnabled: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!needsSetup && session === null}>
        <Stack.Screen name="(unprotected)" />
      </Stack.Protected>
    </Stack>
  );
}
