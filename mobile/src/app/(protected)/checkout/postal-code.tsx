import { useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';

import { useSession } from '@/auth/session';
import { CheckoutAddressStatus } from '@/components/checkout-address-step';
import { PostalCodeStep } from '@/components/postal-code-step';
import {
  persistCheckoutAddress,
  useCheckoutAddress,
} from '@/hooks/use-checkout-address';
import { isDeliveryAddress, isStreetNumber } from '@/models/postal-code';

export default function CheckoutPostalCodeScreen() {
  const { streetNumber, restaurantId } = useLocalSearchParams<{
    streetNumber?: string;
    restaurantId?: string;
  }>();
  const address = useCheckoutAddress();
  const id = useRef<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const { session } = useSession();
  const client = useQueryClient();
  const checkout = {
    pathname: '/checkout',
    params: { streetNumber, restaurantId },
  } as const;
  if (address.isPending || address.isError) {
    return (
      <CheckoutAddressStatus
        loading={address.isPending}
        onRetry={() => address.refetch()}
      />
    );
  }
  if (
    !isStreetNumber(streetNumber) ||
    (!confirming && isDeliveryAddress(address.data))
  ) {
    return <Redirect href={checkout} />;
  }
  return (
    <PostalCodeStep
      streetNumber={streetNumber}
      canConfirm={!!session && session.kind !== 'demo'}
      onBack={() =>
        router.canGoBack() ? router.back() : router.replace(checkout)
      }
      onConfirm={async (details) => {
        if (!session || session.kind === 'demo')
          throw new Error('Entre na sua conta para salvar o endereço.');
        setConfirming(true);
        id.current ??= randomUUID();
        try {
          await persistCheckoutAddress(client, session, id.current, {
            ...details,
            streetNumber,
          });
        } catch (error) {
          setConfirming(false);
          throw error;
        }
      }}
      onComplete={() =>
        router.dismissTo({ pathname: '/checkout', params: { restaurantId } })
      }
    />
  );
}
