import { useMutation, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { useSession } from '@/auth/session';
import { StreetNumberStep } from '@/components/street-number-step';
import { firstAddressKey } from '@/hooks/use-first-address';
import { useFirstAddressDraft } from '@/hooks/use-first-address-draft';
import { type PendingAddress, writeFirstAddress } from '@/models/first-address';

export default function FirstAddressStreetNumberScreen() {
  const address = useFirstAddressDraft((state) => state.address);
  const { session } = useSession();
  const client = useQueryClient();
  const [recordId] = useState(randomUUID);
  const save = useMutation({
    networkMode: 'always',
    mutationFn: async (record: PendingAddress) => {
      await writeFirstAddress(record);
      client.setQueryData(firstAddressKey, record);
    },
  });

  if (!address) return <Redirect href="/first-address" />;
  return (
    <StreetNumberStep
      onBack={() => router.dismissTo('/first-address')}
      saving={save.isPending}
      error={
        save.isError
          ? 'Não foi possível guardar o endereço. Tente novamente.'
          : undefined
      }
      onContinue={(streetNumber) =>
        save.mutate({
          id: recordId,
          userId: session && session.kind !== 'demo' ? session.user.id : null,
          address: { ...address, streetNumber },
        })
      }
    />
  );
}
