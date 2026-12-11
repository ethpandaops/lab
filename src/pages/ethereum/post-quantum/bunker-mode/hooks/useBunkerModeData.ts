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
  /** Every day of the range with holders recorded, oldest first. The range ends on the latest day recorded */
  days: ExposureDay[];
  /** The same days' new never-signed holders and never-signed holders that signed, at `minEthTier`'s band or above */
  flows: FlowDay[];
  isLoading: boolean;
  error: Error | null;
}

const DAY_MS = 86_400_000;

const dayFilter = (range: BunkerRange, latestDay: string): Record<string, string> => {
  const days = BUNKER_RANGE_DAYS[range];
  return days === null
    ? { day_start_date_ne: currentUtcDate() }
    : { day_start_date_in_values: completeUtcDays(days, Date.parse(`${latestDay}T00:00:00Z`) + DAY_MS).join(',') };
};

/**
 * Holders at the cutoff or above by key exposure and balance band, and the addresses at `minEthTier`'s ETH band or above
 * that became or stopped being never-signed holders, on each day of the range. The range ends on the latest day
 * recorded, so it has data while the tables trail the chain. Keeps the previous range on screen while the next loads.
 */
export function useBunkerModeData(range: BunkerRange, minEthTier: number): BunkerModeData {
  const { currentNetwork } = useNetwork();
  const network = currentNetwork?.name;

  const latest = useQuery({
    queryKey: ['bunker-mode', 'latest-day', network],
    queryFn: async ({ signal }) => {
      const { data } = await fctAddressEthBalanceByKeyExposureDailyServiceList({
        query: { day_start_date_ne: currentUtcDate(), order_by: 'day_start_date desc', page_size: 1 },
        signal,
        throwOnError: true,
      });
      return data.fct_address_eth_balance_by_key_exposure_daily?.[0]?.day_start_date ?? null;
    },
    enabled: !!network,
  });
  const latestDay = latest.data ?? null;

  const holders = useQuery({
    queryKey: ['bunker-mode', 'holders', network, range, latestDay],
    queryFn: ({ signal }) =>
      fetchAllPages<FctAddressEthBalanceByKeyExposureDaily>(
        fctAddressEthBalanceByKeyExposureDailyServiceList,
        { query: { ...dayFilter(range, latestDay ?? ''), page_size: 10_000 } },
        'fct_address_eth_balance_by_key_exposure_daily',
        signal
      ),
    enabled: !!network && !!latestDay,
    placeholderData: keepPreviousData,
  });

  const transitions = useQuery({
    queryKey: ['bunker-mode', 'transitions', network, range, latestDay],
    queryFn: async ({ signal }) => {
      const filter = dayFilter(range, latestDay ?? '');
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
    enabled: !!network && !!latestDay,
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
    isLoading: !network || latest.isLoading || holders.isLoading || transitions.isLoading,
    error: (latest.error ?? holders.error ?? transitions.error) as Error | null,
  };
}
