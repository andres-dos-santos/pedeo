import { Stack } from 'expo-router';

import { CartProvider } from '@/hooks/use-cart';

export const unstable_settings = { anchor: '(tabs)' };

export default function ProtectedLayout() {
  return (
    <CartProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
      </Stack>
    </CartProvider>
  );
}
