import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ActivityIndicator } from 'react-native';

import { useSession } from '@/auth/session';
import {
  CheckoutAddressStep,
  CheckoutAddressStatus,
} from '@/components/checkout-address-step';
import { FirstAddressForm } from '@/components/first-address-form';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { persistCheckoutAddress } from '@/hooks/use-checkout-address';
import { firstAddressKey, useFirstAddress } from '@/hooks/use-first-address';
import { locateDeliveryAddress } from '@/models/current-address';
import { type PendingAddress, writeFirstAddress } from '@/models/first-address';
import type { AuthSession } from '@/models/users';

export default function FirstAddressScreen() {
  const { session } = useSession();
  const { query } = useFirstAddress();
  const client = useQueryClient();
  const record = query.data;
  if (query.isError) {
    return (
      <CheckoutAddressStatus loading={false} onRetry={() => query.refetch()} />
    );
  }
  if (typeof record === 'object' && session && session.kind !== 'demo') {
    return <SyncAddress session={session} record={record} />;
  }
  if (record !== 'locate' && record !== 'manual') return null;
  return (
    <FirstAddressForm
      locate={record === 'locate'}
      locateAddress={async () => {
        // If the app closes during the OS prompt, resume with CEP next time.
        await writeFirstAddress('manual');
        return locateDeliveryAddress();
      }}
      onSkip={async () => {
        await writeFirstAddress('done');
        client.setQueryData(firstAddressKey, 'done');
      }}
    />
  );
}

function SyncAddress({
  session,
  record,
}: {
  session: AuthSession;
  record: PendingAddress;
}) {
  const client = useQueryClient();
  const sync = useQuery({
    queryKey: ['save-first-address', session.user.id, record.id],
    queryFn: async () => {
      if (record.userId && record.userId !== session.user.id) return false;
      if (!record.userId) {
        const claimed = { ...record, userId: session.user.id };
        await writeFirstAddress(claimed);
        client.setQueryData(firstAddressKey, claimed);
      }
      await persistCheckoutAddress(client, session, record.id, record.address);
      await writeFirstAddress('done');
      client.setQueryData(firstAddressKey, 'done');
      return true;
    },
    staleTime: Infinity,
    retry: false,
    networkMode: 'always',
  });
  return (
    <CheckoutAddressStep title="Endereço de entrega" onBack={null}>
      {sync.isError ? (
        <>
          <Text accessibilityRole="alert">{sync.error.message}</Text>
          <Button.Root onPress={() => sync.refetch()}>
            <Button.Label>Tentar novamente</Button.Label>
          </Button.Root>
        </>
      ) : (
        <ActivityIndicator accessibilityLabel="Salvando endereço" />
      )}
    </CheckoutAddressStep>
  );
}
