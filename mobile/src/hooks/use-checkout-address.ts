import { type QueryClient, useQuery } from '@tanstack/react-query';

import { useSession } from '@/auth/session';
import { readSavedAddress, saveCheckoutAddress } from '@/models/postal-code';
import { type Address, type AuthSession, usersModel } from '@/models/users';

export async function persistCheckoutAddress(
  client: QueryClient,
  session: AuthSession,
  id: string,
  address: Address,
) {
  await usersModel.saveAddress(session.accessToken, id, address);
  await saveCheckoutAddress(session.user.id, address);
  client.setQueryData(checkoutAddressKey(session.user.id), address);
  client.setQueryData(
    ['first-order-postal-code', session.user.id],
    address.postalCode,
  );
}

export const checkoutAddressKey = (userId: string | null) =>
  ['checkout-address', userId] as const;

export function useCheckoutAddress() {
  const { session } = useSession();
  const userId = session && session.kind !== 'demo' ? session.user.id : null;
  return useQuery({
    queryKey: checkoutAddressKey(userId),
    queryFn: () => (userId ? readSavedAddress(userId) : null),
    staleTime: Infinity,
    networkMode: 'always',
    retry: false,
  });
}
