import { useMutation, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useId, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  addressFieldFontSize,
  CheckoutAddressStep,
} from '@/components/checkout-address-step';
import { CheckoutPostalCodeModal } from '@/components/checkout-postal-code-modal';
import { PostalCodeStep } from '@/components/postal-code-step';
import { Shimmer } from '@/components/ui/skeleton';
import { useFirstAddressDraft } from '@/hooks/use-first-address-draft';
import type { AddressDetails } from '@/models/postal-code';

type Props = {
  locate: boolean;
  locateAddress: () => Promise<AddressDetails | null>;
  onSkip: () => void | Promise<void>;
};

export function FirstAddressForm({
  locate,
  locateAddress,
  onSkip,
}: Props) {
  const formId = useId();
  const [manual, setManual] = useState(!locate);
  const setAddress = useFirstAddressDraft((state) => state.setAddress);
  useEffect(() => () => setAddress(null), [setAddress]);
  const location = useQuery({
    queryKey: ['first-address-location', formId],
    queryFn: locateAddress,
    enabled: locate && !manual,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    networkMode: 'always',
  });
  const skip = useMutation({
    networkMode: 'always',
    mutationFn: async () => onSkip(),
  });

  function confirmAddress(address: AddressDetails) {
    setAddress(address);
    setManual(true);
    router.push('/first-address/street-number');
  }
  if (manual || location.isError || location.data === null) {
    return (
      <PostalCodeStep
        onBack={() => skip.mutate()}
        onComplete={confirmAddress}
      />
    );
  }
  return (
    <CheckoutAddressStep title="Endereço de entrega" onBack={null}>
      {location.data ? (
        <CheckoutPostalCodeModal
          suggestion={location.data}
          postalCode={location.data.postalCode}
          onDismiss={(details) => {
            if (details) confirmAddress(details);
            else setManual(true);
          }}
        />
      ) : (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Localizando endereço"
          accessibilityState={{ busy: true }}
        >
          <Shimmer style={styles.postalCode} />
        </View>
      )}
    </CheckoutAddressStep>
  );
}

const styles = StyleSheet.create({
  postalCode: {
    width: '100%',
    height: addressFieldFontSize,
    marginVertical: 16,
  },
});
