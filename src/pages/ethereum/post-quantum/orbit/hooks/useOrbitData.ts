import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fctValidatorTopNByAttributionDailyServiceList } from '@/api/sdk.gen';
import type { FctValidatorTopNByAttributionDaily } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import type { CoreSize, CountRole, HolderView } from '@/pages/ethereum/post-quantum/orbit/constants';
import {
  coreDays,
  latestRows,
  roleSummaries,
  type CoreDay,
  type RoleSummary,
} from '@/pages/ethereum/post-quantum/orbit/utils/core';
import { fetchAllPages } from '@/utils/api-pagination';
import { completeUtcDays, currentUtcDate } from '@/utils/time';

export interface OrbitData {
  /** Every complete day of the core over the days asked for, oldest first, up to the latest recorded */
  days: CoreDay[];
  /** What counting the latest day's core by each role says */
  roles: Record<CountRole, RoleSummary>;
  /** The latest day's rows, with every role, at its latest snapshot */
  todayRows: FctValidatorTopNByAttributionDaily[];
  /** Whether the network is one the core is tracked on */
  supported: boolean;
  isLoading: boolean;
  /** Whether more days are loading while the previous ones stay on screen */
  refreshing: boolean;
  error: Error | null;
}

const DAY_MS = 86_400_000;

/**
 * The core of `coreSize` validators by holder on each complete day of the last `days` before the latest day recorded,
 * or every day when `days` is null.
 */
export function useOrbitData(coreSize: CoreSize, view: HolderView, days: number | null): OrbitData {
  const { currentNetwork } = useNetwork();
  const network = currentNetwork?.name;
  const supported = network === 'mainnet';

  const latest = useQuery({
    queryKey: ['pq-orbit', 'latest-day', network, coreSize],
    queryFn: async ({ signal }) => {
      const { data } = await fctValidatorTopNByAttributionDailyServiceList({
        query: {
          day_start_date_ne: currentUtcDate(),
          top_n_eq: coreSize,
          validator_count_gt: 0,
          order_by: 'day_start_date desc',
          page_size: 1,
        },
        signal,
        throwOnError: true,
      });
      return data.fct_validator_top_n_by_attribution_daily?.[0]?.day_start_date ?? null;
    },
    enabled: supported,
  });
  const latestDay = latest.data ?? null;

  const dayFilter = useMemo((): Record<string, string> | null => {
    if (!latestDay) return null;
    if (days === null) return { day_start_date_ne: currentUtcDate() };
    return {
      day_start_date_in_values: completeUtcDays(days + 1, Date.parse(`${latestDay}T00:00:00Z`) + DAY_MS).join(','),
    };
  }, [latestDay, days]);

  const rows = useQuery({
    queryKey: ['pq-orbit', 'core', network, coreSize, dayFilter],
    queryFn: ({ signal }) =>
      fetchAllPages<FctValidatorTopNByAttributionDaily>(
        fctValidatorTopNByAttributionDailyServiceList,
        { query: { ...dayFilter, top_n_eq: coreSize, validator_count_gt: 0, page_size: 10_000 } },
        'fct_validator_top_n_by_attribution_daily',
        signal
      ),
    enabled: supported && dayFilter !== null,
    placeholderData: keepPreviousData,
  });

  const coreByDay = useMemo(() => coreDays(rows.data ?? [], view), [rows.data, view]);
  const todayRows = useMemo(() => latestRows(rows.data ?? []), [rows.data]);
  const roles = useMemo(() => roleSummaries(todayRows), [todayRows]);

  const failure = latest.error ?? latest.failureReason ?? rows.error ?? rows.failureReason ?? null;

  return {
    days: coreByDay,
    roles,
    todayRows,
    supported,
    isLoading: !network || (supported && !failure && (latest.isLoading || (latestDay !== null && rows.isLoading))),
    refreshing: rows.isPlaceholderData,
    error: failure,
  };
}
