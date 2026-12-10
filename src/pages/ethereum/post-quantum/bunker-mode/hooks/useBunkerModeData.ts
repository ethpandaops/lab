import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import {
  fctAddressEthBalanceByKeyExposureDailyServiceList,
  fctAddressKeyExposureTransitionDailyServiceList,
} from '@/api/sdk.gen';
import type { FctAddressEthBalanceByKeyExposureDaily, FctAddressKeyExposureTransitionDaily } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { BUNKER_RANGE_DAYS, type BunkerRange } from '@/pages/ethereum/post-quantum/bunker-mode/constants';
import {
  BELOW_CUTOFF,
  exposureDays,
  flowDays,
  type ExposureDay,
  type FlowDay,
} from '@/pages/ethereum/post-quantum/bunker-mode/utils/key-exposure';
import { fetchAllPages } from '@/utils/api-pagination';
import { completeUtcDays, currentUtcDate } from '@/utils/time';

export interface BunkerModeData {
  /** Every complete day of the range with holders recorded, oldest first */
  days: ExposureDay[];
  /** The same days' new never-signed holders and never-signed holders that signed, at `minEthTier`'s band or above */
  flows: FlowDay[];
  isLoading: boolean;
  error: Error | null;
}

const dayFilter = (range: BunkerRange): Record<string, string> => {
  const days = BUNKER_RANGE_DAYS[range];
  return days === null
    ? { day_start_date_ne: currentUtcDate() }
    : { day_start_date_in_values: completeUtcDays(days).join(',') };
};

/**
 * Holders at the cutoff or above by key exposure and balance band, and the addresses at `minEthTier`'s ETH band or above
 * that became or stopped being never-signed holders, on each day of the range. Keeps the previous range on screen while
 * the next loads.
 */
export function useBunkerModeData(range: BunkerRange, minEthTier: number): BunkerModeData {
  const { currentNetwork } = useNetwork();
  const network = currentNetwork?.name;

  const holders = useQuery({
    queryKey: ['bunker-mode', 'holders', network, range],
    queryFn: ({ signal }) =>
      fetchAllPages<FctAddressEthBalanceByKeyExposureDaily>(
        fctAddressEthBalanceByKeyExposureDailyServiceList,
        { query: { ...dayFilter(range), page_size: 10_000 } },
        'fct_address_eth_balance_by_key_exposure_daily',
        signal
      ),
    enabled: !!network,
    placeholderData: keepPreviousData,
  });

  const transitions = useQuery({
    queryKey: ['bunker-mode', 'transitions', network, range],
    queryFn: async ({ signal }) => {
      const filter = dayFilter(range);
      const [arrived, signed] = await Promise.all([
        fetchAllPages<FctAddressKeyExposureTransitionDaily>(
          fctAddressKeyExposureTransitionDailyServiceList,
          {
            query: {
              ...filter,
              from_key_exposure_eq: BELOW_CUTOFF,
              to_key_exposure_eq: 'never_signed',
              page_size: 10_000,
            },
          },
          'fct_address_key_exposure_transition_daily',
          signal
        ),
        fetchAllPages<FctAddressKeyExposureTransitionDaily>(
          fctAddressKeyExposureTransitionDailyServiceList,
          {
            query: {
              ...filter,
              from_key_exposure_eq: 'never_signed',
              to_key_exposure_in_values: `signed,${BELOW_CUTOFF}`,
              page_size: 10_000,
            },
          },
          'fct_address_key_exposure_transition_daily',
          signal
        ),
      ]);
      return [...arrived, ...signed];
    },
    enabled: !!network,
    placeholderData: keepPreviousData,
  });

  const days = useMemo(() => exposureDays(holders.data ?? []), [holders.data]);
  const flows = useMemo(
    () =>
      flowDays(
        transitions.data ?? [],
        days.map(d => d.day),
        minEthTier
      ),
    [transitions.data, days, minEthTier]
  );

  return {
    days,
    flows,
    isLoading: !network || holders.isLoading || transitions.isLoading,
    error: (holders.error ?? transitions.error) as Error | null,
  };
}
