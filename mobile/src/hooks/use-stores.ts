import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';

import { getStore, listStores } from '@/models/stores';

const staleTime = 60_000;
const storesQuery = queryOptions({
  queryKey: ['stores'] as const,
  queryFn: listStores,
  staleTime,
  retry: false,
});

export function useStores() {
  return useQuery(storesQuery);
}

export function useStore(id: string) {
  const client = useQueryClient();
  return useQuery({
    queryKey: ['stores', id],
    queryFn: () => getStore(id),
    initialData: () =>
      client
        .getQueryData(storesQuery.queryKey)
        ?.find((store) => store.id === id),
    initialDataUpdatedAt: () =>
      client.getQueryState(storesQuery.queryKey)?.dataUpdatedAt,
    staleTime,
    retry: false,
  });
}
