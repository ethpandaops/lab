import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fctValidatorCountByCredentialTypeDailyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { CREDENTIAL_TYPES, type CredentialType } from '@/pages/ethereum/validators/utils/overview';
import { currentUtcDate } from '@/utils/time';

const GWEI = 1e9;

export interface CredentialDay {
  day: string;
  /** Snapshot epoch: the day's last */
  epoch: number;
  /** Active validators and their effective balance in ETH, per credential type */
  byType: Record<CredentialType, { count: number; stakeEth: number }>;
  activeCount: number;
  totalStakeEth: number;
}

/**
 * Active validators and stake per credential type, one row per complete UTC day from `fromEpoch` on, oldest first.
 * Totals cover every credential type; `byType` holds the ones Lab charts. Keeps the previous range's days on screen
 * while the next loads, and reports a failed read while the query keeps retrying it.
 */
export function useCredentialHistory(fromEpoch: number | undefined): {
  days: CredentialDay[];
  isLoading: boolean;
  error: Error | null;
} {
  const query = useQuery({
    ...fctValidatorCountByCredentialTypeDailyServiceListOptions({
      query: {
        day_start_date_ne: currentUtcDate(),
        epoch_gte: fromEpoch,
        order_by: 'day_start_date',
        page_size: 10_000,
      },
    }),
    enabled: fromEpoch !== undefined,
    placeholderData: keepPreviousData,
  });

  const days = useMemo(() => {
    const byDay = new Map<string, CredentialDay>();
    for (const row of query.data?.fct_validator_count_by_credential_type_daily ?? []) {
      const ct = row.credential_type as CredentialType;
      const day = row.day_start_date ?? '';
      const entry =
        byDay.get(day) ??
        ({
          day,
          epoch: row.epoch ?? 0,
          byType: Object.fromEntries(
            CREDENTIAL_TYPES.map(t => [t, { count: 0, stakeEth: 0 }])
          ) as CredentialDay['byType'],
          activeCount: 0,
          totalStakeEth: 0,
        } satisfies CredentialDay);
      const count = row.active_validator_count ?? 0;
      const stakeEth = (row.active_effective_balance ?? 0) / GWEI;
      if (CREDENTIAL_TYPES.includes(ct)) entry.byType[ct] = { count, stakeEth };
      entry.activeCount += count;
      entry.totalStakeEth += stakeEth;
      byDay.set(day, entry);
    }
    return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
  }, [query.data]);

  return {
    days,
    isLoading: query.isLoading && !query.failureReason,
    error: (query.error ?? query.failureReason ?? null) as Error | null,
  };
}
