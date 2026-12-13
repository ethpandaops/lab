import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fctAddressSigningAfterDormancyDailyServiceList } from '@/api/sdk.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { weiToEth, type Dormancy } from '@/pages/ethereum/post-quantum/bunker-mode/utils/key-exposure';
import { offsetPageToken } from '@/utils/page-token';

export interface SignedAgain {
  address: string;
  /** UTC day it signed again */
  day: string;
  /** Unix seconds of the block it signed again in, and of the block it signed in before that */
  signedAt: number;
  signedBefore: number;
  dormancy: Dormancy;
  /** Balance at the end of the day before, in ETH */
  eth: number;
}

/**
 * One page of the signed holders that signed again after a year or more on the range's days, largest balance first,
 * keeping only balances of `minEth` or more. Keeps the previous page on screen while the next loads.
 */
export function useSignedAgain(
  rangeFilter: Record<string, string>,
  minEth: number,
  pageIndex: number,
  pageSize: number
): { rows: SignedAgain[]; isLoading: boolean; error: Error | null } {
  const { currentNetwork } = useNetwork();

  const result = useQuery({
    queryKey: ['bunker-mode', 'signed-again', currentNetwork?.name, rangeFilter, pageIndex, pageSize],
    queryFn: async ({ signal }) => {
      const { data } = await fctAddressSigningAfterDormancyDailyServiceList({
        query: {
          ...rangeFilter,
          order_by: 'balance desc',
          page_size: pageSize,
          page_token: offsetPageToken(pageIndex, pageSize),
        },
        signal,
        throwOnError: true,
      });
      return (data.fct_address_signing_after_dormancy_daily ?? []).map(
        (row): SignedAgain => ({
          address: row.address ?? '',
          day: row.day_start_date ?? '',
          signedAt: row.block_date_time ?? 0,
          signedBefore: row.previous_block_date_time ?? 0,
          dormancy: (row.dormancy ?? 1) as Dormancy,
          eth: weiToEth(row.balance),
        })
      );
    },
    enabled: !!currentNetwork && Object.keys(rangeFilter).length > 0,
    placeholderData: keepPreviousData,
  });

  return {
    rows: (result.data ?? []).filter(row => row.eth >= minEth),
    isLoading: result.isLoading,
    error: result.error as Error | null,
  };
}
