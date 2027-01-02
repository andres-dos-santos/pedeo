import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { CartContents } from '@/components/cart-contents';
import { CheckoutAddressStatus } from '@/components/checkout-address-step';
import { StreetNumberStep } from '@/components/street-number-step';
import { SectionTitle } from '@/components/ui/h2';
import { Text } from '@/components/ui/text';
import { font } from '@/constants/font';
import { useCart } from '@/hooks/use-cart';
import { useCheckoutAddress } from '@/hooks/use-checkout-address';
import { useTheme } from '@/hooks/use-theme';
import { isDeliveryAddress } from '@/models/postal-code';

export default function CheckoutScreen() {
  const { streetNumber, restaurantId } = useLocalSearchParams<{
    streetNumber?: string;
    restaurantId?: string;
  }>();
  const address = useCheckoutAddress();
  const { summary, confirm } = useCart();
  const [error, setError] = useState('');
  const colors = useTheme();
  if (address.isPending || address.isError) {
    return (
      <CheckoutAddressStatus
        loading={address.isPending}
        onRetry={() => address.refetch()}
      />
    );
  }
  const saved = address.data;
  if (!isDeliveryAddress(saved)) {
    return (
      <StreetNumberStep
        initialNumber={streetNumber ?? saved?.streetNumber}
        onContinue={(number) =>
          router.navigate({
            pathname: '/checkout/postal-code',
            params: { streetNumber: number, restaurantId },
          })
        }
      />
    );
  }

  const groups = restaurantId
    ? summary.groups.filter((group) => group.id === restaurantId)
    : summary.groups;
  return (
    <CartContents
      title="Revisão do pedido"
      groups={groups}
      confirmLabel="Enviar pedido"
      onConfirm={() => {
        try {
          confirm(
            groups.map((group) => group.id),
            saved,
          );
          router.dismissTo('/cart');
        } catch (error) {
          setError(
            error instanceof Error
              ? error.message
              : 'Não foi possível salvar o pedido. Tente novamente.',
          );
        }
      }}
      onBack={() =>
        router.canGoBack() ? router.back() : router.replace('/cart')
      }
    >
      <SectionTitle>Endereço de entrega</SectionTitle>
      <Text style={[styles.address, { color: colors.text }]}>
        {saved.street}, {saved.streetNumber}
        {'\n'}
        {saved.neighborhood} · {saved.city} · {saved.state}
        {'\n'}
        CEP {saved.postalCode}
      </Text>
      {!!error && (
        <Text accessibilityRole="alert" style={{ color: colors.error }}>
          {error}
        </Text>
      )}
    </CartContents>
  );
}

const styles = StyleSheet.create({
  address: { fontFamily: font.sans[400], fontSize: 14, lineHeight: 20 },
});
