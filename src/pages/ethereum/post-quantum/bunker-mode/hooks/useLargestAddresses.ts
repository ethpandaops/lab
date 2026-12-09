import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query';

import { fctAddressEthBalanceDailyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { fctAddressEthBalanceDailyServiceList } from '@/api/sdk.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { LARGEST_PAGE } from '@/pages/ethereum/post-quantum/bunker-mode/constants';
import { CUTOFF_ETH, weiToEth, type KeyExposure } from '@/pages/ethereum/post-quantum/bunker-mode/utils/key-exposure';

export interface LargestAddress {
  address: string;
  exposure: KeyExposure;
  /** Balance at the end of the range's last day, in ETH */
  eth: number;
  /** Balance at the end of the range's first day in ETH, null when the address held under the cutoff then */
  ethFrom: number | null;
}

/**
 * The `limit` largest balances on `day`, of one key exposure or all, with each address's balance on `fromDay`. Keeps
 * the previous rows on screen while a new filter or a longer list loads.
 */
export function useLargestAddresses(
  day: string | undefined,
  fromDay: string | undefined,
  exposure: KeyExposure | 'all',
  limit: number
): { rows: LargestAddress[]; isLoading: boolean; isFetching: boolean; error: Error | null } {
  const { currentNetwork } = useNetwork();

  const top = useQuery({
    ...fctAddressEthBalanceDailyServiceListOptions({
      query: {
        day_start_date_eq: day,
        order_by: 'balance desc',
        page_size: limit,
        ...(exposure !== 'all' && { key_exposure_eq: exposure }),
      },
    }),
    enabled: !!day,
    placeholderData: keepPreviousData,
  });
  const addresses = (top.data?.fct_address_eth_balance_daily ?? []).flatMap(row => (row.address ? [row.address] : []));

  const batches: string[][] = [];
  for (let i = 0; i < addresses.length; i += LARGEST_PAGE) batches.push(addresses.slice(i, i + LARGEST_PAGE));
  const earlier = useQueries({
    queries: batches.map(batch => ({
      queryKey: ['bunker-mode', 'balance-on', currentNetwork?.name, fromDay, batch.join(',')],
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const { data } = await fctAddressEthBalanceDailyServiceList({
          query: { day_start_date_eq: fromDay, address_in_values: batch.join(','), page_size: batch.length },
          signal,
          throwOnError: true,
        });
        return data.fct_address_eth_balance_daily ?? [];
      },
      enabled: !!fromDay && fromDay !== day,
    })),
  });

  const sameDay = fromDay === day;
  const pending = earlier.findIndex(q => !q.data);
  const loadedBatches = sameDay || pending < 0 ? batches.length : pending;
  const before = new Map<string, number>();
  for (const q of earlier) for (const row of q.data ?? []) before.set(row.address ?? '', weiToEth(row.balance));
  const rows: LargestAddress[] = (top.data?.fct_address_eth_balance_daily ?? [])
    .slice(0, loadedBatches * LARGEST_PAGE)
    .map(row => {
      const eth = weiToEth(row.balance);
      const from = sameDay ? eth : (before.get(row.address ?? '') ?? 0);
      return {
        address: row.address ?? '',
        exposure: row.key_exposure as KeyExposure,
        eth,
        ethFrom: from >= CUTOFF_ETH ? from : null,
      };
    });

  return {
    rows,
    isLoading: rows.length === 0 && (top.isLoading || earlier.some(q => q.isLoading)),
    isFetching: top.isFetching || earlier.some(q => q.isFetching),
    error: (top.error ?? earlier.find(q => q.error)?.error ?? null) as Error | null,
  };
}
