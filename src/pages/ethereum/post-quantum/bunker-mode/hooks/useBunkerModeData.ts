import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import {
  fctAddressEthBalanceByDormancyDailyServiceList,
  fctAddressEthBalanceByKeyExposureDailyServiceList,
  fctAddressKeyExposureSettledTransitionDailyServiceList,
} from '@/api/sdk.gen';
import type {
  FctAddressEthBalanceByDormancyDaily,
  FctAddressEthBalanceByKeyExposureDaily,
  FctAddressKeyExposureSettledTransitionDaily,
} from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { BUNKER_RANGE_DAYS, type BunkerRange } from '@/pages/ethereum/post-quantum/bunker-mode/constants';
import {
  BELOW_CUTOFF,
  exposureDays,
  flowDays,
  idleDays,
  type ExposureDay,
  type FlowDay,
  type IdleDay,
} from '@/pages/ethereum/post-quantum/bunker-mode/utils/key-exposure';
import { fetchAllPages } from '@/utils/api-pagination';
import { completeUtcDays, currentUtcDate } from '@/utils/time';

export interface BunkerModeData {
  /** Every day of the range with holders recorded, oldest first. The range ends on the latest day recorded */
  days: ExposureDay[];
  /**
   * New never-signed holders and never-signed holders that signed at `minEthTier`'s band or above, on the range's days
   * up to `flowsThrough`
   */
  flows: FlowDay[];
  /** Latest day whose moves are known, 6 days behind the holders since a move counts once it has held 7 days */
  flowsThrough: string | null;
  /** The range's days with signed holders by how long since they last signed, oldest first */
  idle: IdleDay[];
  /** Filter on day_start_date that selects the range's days in any of the bunker mode tables */
  rangeFilter: Record<string, string>;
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
 * Holders at the cutoff or above by key exposure and balance band, signed holders by how long since they last signed,
 * and the addresses at `minEthTier`'s ETH band or above that became or stopped being never-signed holders, on each day
 * of the range. The range ends on the latest day recorded, so it has data while the tables trail the chain. Keeps the
 * previous range on screen while the next loads.
 */
export function useBunkerModeData(range: BunkerRange, minEthTier: number): BunkerModeData {
  const { currentNetwork } = useNetwork();
  const network = currentNetwork?.name;

  const latest = useQuery({
    queryKey: ['bunker-mode', 'latest-day', network],
    queryFn: async ({ signal }) => {
      const query = { day_start_date_ne: currentUtcDate(), order_by: 'day_start_date desc', page_size: 1 };
      const [holdersDay, flowsDay] = await Promise.all([
        fctAddressEthBalanceByKeyExposureDailyServiceList({ query, signal, throwOnError: true }),
        fctAddressKeyExposureSettledTransitionDailyServiceList({ query, signal, throwOnError: true }),
      ]);
      return {
        holders: holdersDay.data.fct_address_eth_balance_by_key_exposure_daily?.[0]?.day_start_date ?? null,
        flows: flowsDay.data.fct_address_key_exposure_settled_transition_daily?.[0]?.day_start_date ?? null,
      };
    },
    enabled: !!network,
  });
  const latestDay = latest.data?.holders ?? null;
  const flowsThrough = latest.data?.flows ?? null;
  const rangeFilter = useMemo(() => (latestDay ? dayFilter(range, latestDay) : {}), [range, latestDay]);

  const holders = useQuery({
    queryKey: ['bunker-mode', 'holders', network, rangeFilter],
    queryFn: ({ signal }) =>
      fetchAllPages<FctAddressEthBalanceByKeyExposureDaily>(
        fctAddressEthBalanceByKeyExposureDailyServiceList,
        { query: { ...rangeFilter, page_size: 10_000 } },
        'fct_address_eth_balance_by_key_exposure_daily',
        signal
      ),
    enabled: !!network && !!latestDay,
    placeholderData: keepPreviousData,
  });

  const dormancy = useQuery({
    queryKey: ['bunker-mode', 'dormancy', network, rangeFilter],
    queryFn: ({ signal }) =>
      fetchAllPages<FctAddressEthBalanceByDormancyDaily>(
        fctAddressEthBalanceByDormancyDailyServiceList,
        { query: { ...rangeFilter, page_size: 10_000 } },
        'fct_address_eth_balance_by_dormancy_daily',
        signal
      ),
    enabled: !!network && !!latestDay,
    placeholderData: keepPreviousData,
  });

  const transitions = useQuery({
    queryKey: ['bunker-mode', 'transitions', network, rangeFilter],
    queryFn: async ({ signal }) => {
      const page = (query: Record<string, string>): Promise<FctAddressKeyExposureSettledTransitionDaily[]> =>
        fetchAllPages<FctAddressKeyExposureSettledTransitionDaily>(
          fctAddressKeyExposureSettledTransitionDailyServiceList,
          { query: { ...rangeFilter, ...query, page_size: 10_000 } },
          'fct_address_key_exposure_settled_transition_daily',
          signal
        );
      const [arrived, signed] = await Promise.all([
        page({ from_key_exposure_eq: BELOW_CUTOFF, to_key_exposure_eq: 'never_signed' }),
        page({ from_key_exposure_eq: 'never_signed', to_key_exposure_in_values: `signed,${BELOW_CUTOFF}` }),
      ]);
      return [...arrived, ...signed];
    },
    enabled: !!network && !!latestDay,
    placeholderData: keepPreviousData,
  });

  const days = useMemo(() => exposureDays(holders.data ?? []), [holders.data]);
  const idle = useMemo(() => idleDays(dormancy.data ?? []), [dormancy.data]);
  const flows = useMemo(
    () =>
      flowDays(
        transitions.data ?? [],
        days.flatMap(d => (flowsThrough !== null && d.day <= flowsThrough ? [d.day] : [])),
        minEthTier
      ),
    [transitions.data, days, flowsThrough, minEthTier]
  );

  return {
    days,
    flows,
    flowsThrough,
    idle,
    rangeFilter,
    isLoading: !network || latest.isLoading || holders.isLoading || dormancy.isLoading || transitions.isLoading,
    error: (latest.error ?? holders.error ?? dormancy.error ?? transitions.error) as Error | null,
  };
}
