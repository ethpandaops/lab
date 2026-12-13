import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fctAddressEthBalanceDailyServiceList, intAddressLastSignedServiceList } from '@/api/sdk.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { CUTOFF_ETH, weiToEth, type KeyExposure } from '@/pages/ethereum/post-quantum/bunker-mode/utils/key-exposure';
import { offsetPageToken } from '@/utils/page-token';

export interface LargestAddress {
  address: string;
  exposure: KeyExposure;
  /** Balance at the end of the range's last day, in ETH */
  eth: number;
  /** Balance at the end of the range's first day in ETH, null when the address held under the cutoff then */
  ethFrom: number | null;
  /** Unix seconds of the latest block the address signed in, null when it never signed or is a contract */
  lastSigned: number | null;
}

/**
 * One page of the largest balances on `day`, of one key exposure or all, with each address's balance on `fromDay` and
 * when signed addresses last signed. Keeps the previous page on screen while the next loads.
 */
export function useLargestAddresses(
  day: string | undefined,
  fromDay: string | undefined,
  exposure: KeyExposure | 'all',
  pageIndex: number,
  pageSize: number
): { rows: LargestAddress[]; isLoading: boolean; isFetching: boolean; error: Error | null } {
  const { currentNetwork } = useNetwork();

  const result = useQuery({
    queryKey: ['bunker-mode', 'largest', currentNetwork?.name, day, fromDay, exposure, pageIndex, pageSize],
    queryFn: async ({ signal }): Promise<LargestAddress[]> => {
      const { data: top } = await fctAddressEthBalanceDailyServiceList({
        query: {
          day_start_date_eq: day,
          order_by: 'balance desc',
          page_size: pageSize,
          page_token: offsetPageToken(pageIndex, pageSize),
          ...(exposure !== 'all' && { key_exposure_eq: exposure }),
        },
        signal,
        throwOnError: true,
      });
      const rows = top.fct_address_eth_balance_daily ?? [];
      const addresses = rows.flatMap(row => (row.address ? [row.address] : []));
      const signed = rows.flatMap(row => (row.address && row.key_exposure === 'signed' ? [row.address] : []));

      const [earlier, lastSigned] = await Promise.all([
        fromDay && fromDay !== day && addresses.length > 0
          ? fctAddressEthBalanceDailyServiceList({
              query: {
                day_start_date_eq: fromDay,
                address_in_values: addresses.join(','),
                page_size: addresses.length,
              },
              signal,
              throwOnError: true,
            }).then(({ data }) => data.fct_address_eth_balance_daily ?? [])
          : Promise.resolve([]),
        signed.length > 0
          ? intAddressLastSignedServiceList({
              query: { address_in_values: signed.join(','), page_size: signed.length * 4 },
              signal,
              throwOnError: true,
            }).then(({ data }) => data.int_address_last_signed ?? [])
          : Promise.resolve([]),
      ]);

      const before = new Map(earlier.map(row => [row.address ?? '', weiToEth(row.balance)]));
      const latestSigning = new Map<string, { block: number; time: number }>();
      for (const row of lastSigned) {
        const known = latestSigning.get(row.address ?? '');
        if (!known || (row.block_number ?? 0) > known.block)
          latestSigning.set(row.address ?? '', { block: row.block_number ?? 0, time: row.block_date_time ?? 0 });
      }

      return rows.map(row => {
        const eth = weiToEth(row.balance);
        const from = fromDay === day ? eth : (before.get(row.address ?? '') ?? 0);
        const exposureOf = row.key_exposure as KeyExposure;
        return {
          address: row.address ?? '',
          exposure: exposureOf,
          eth,
          ethFrom: from >= CUTOFF_ETH ? from : null,
          lastSigned: exposureOf === 'signed' ? (latestSigning.get(row.address ?? '')?.time ?? null) : null,
        };
      });
    },
    enabled: !!currentNetwork && !!day,
    placeholderData: keepPreviousData,
  });

  return {
    rows: result.data ?? [],
    isLoading: result.isLoading,
    isFetching: result.isFetching,
    error: result.error as Error | null,
  };
}
