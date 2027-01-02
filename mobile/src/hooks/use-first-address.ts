import { useQuery } from '@tanstack/react-query';

import { useSession } from '@/auth/session';
import { readFirstAddress } from '@/models/first-address';

export const firstAddressKey = ['first-launch-address'] as const;

export function useFirstAddress() {
  const { session } = useSession();
  const userId = session && session.kind !== 'demo' ? session.user.id : null;
  const query = useQuery({
    queryKey: firstAddressKey,
    queryFn: () => readFirstAddress(userId),
    staleTime: Infinity,
    retry: false,
    networkMode: 'always',
  });
  const record = query.data;
  const needsSetup =
    query.isError ||
    record === 'locate' ||
    record === 'manual' ||
    (typeof record === 'object' &&
      !!userId &&
      (!record.userId || record.userId === userId));
  return { query, needsSetup };
}
