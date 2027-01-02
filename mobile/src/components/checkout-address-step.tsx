import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ComponentProps, PropsWithChildren, ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { font } from '@/constants/font';
import { MaxContentWidth } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export const addressFieldFontSize = 24;

type Props = PropsWithChildren<{
  title: string;
  backDisabled?: boolean;
  onBack?: (() => void) | null;
  footer?: ReactNode;
}>;

export function CheckoutAddressStep({
  title,
  backDisabled,
  onBack = () => (router.canGoBack() ? router.back() : router.replace('/')),
  footer,
  children,
}: Props) {
  const colors = useTheme();
  return (
    <SafeAreaView style={[styles.page, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ gestureEnabled: !backDisabled }} />
      <StatusBar style="auto" />
      <KeyboardAvoidingView
        style={styles.page}
        behavior="padding"
        enabled={Platform.OS === 'ios' && !!footer}
      >
        <ScrollView
          style={styles.page}
          contentContainerStyle={[styles.column, styles.content]}
          keyboardShouldPersistTaps="handled"
        >
          <PageHeader
            title={title}
            backDisabled={backDisabled}
            onBack={onBack ?? undefined}
          />
          {children}
        </ScrollView>
        {footer && <View style={[styles.column, styles.footer]}>{footer}</View>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({ style, ...props }: ComponentProps<typeof Input.Field>) {
  const colors = useTheme();
  return (
    <Input.Field
      autoFocus
      placeholderTextColor={colors.textPlaceholderLarge}
      {...props}
      style={[styles.input, { backgroundColor: colors.transparent }, style]}
    />
  );
}

CheckoutAddressStep.Field = Field;

export function CheckoutAddressStatus({
  loading,
  onRetry,
}: {
  loading: boolean;
  onRetry: () => void;
}) {
  return (
    <CheckoutAddressStep
      title={
        loading ? 'Carregando pedido' : 'Não foi possível ler o endereço salvo'
      }
    >
      {loading ? (
        <ActivityIndicator accessibilityLabel="Carregando pedido" />
      ) : (
        <Button.Root onPress={onRetry}>
          <Button.Label>Tentar novamente</Button.Label>
        </Button.Root>
      )}
    </CheckoutAddressStep>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  column: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  content: { padding: 20, gap: 20 },
  footer: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 20 },
  input: {
    borderWidth: 0,
    paddingHorizontal: 0,
    fontFamily: font.sans[600],
    fontSize: addressFieldFontSize,
  },
});
