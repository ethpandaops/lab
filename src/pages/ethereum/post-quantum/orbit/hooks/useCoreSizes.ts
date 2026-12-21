import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { fctValidatorTopNByAttributionDailyServiceList } from '@/api/sdk.gen';
import type { FctValidatorTopNByAttributionDaily } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { CORE_SIZES, type CoreSize, type HolderView } from '@/pages/ethereum/post-quantum/orbit/constants';
import { coreDays } from '@/pages/ethereum/post-quantum/orbit/utils/core';
import type { CoreSpan } from '@/pages/ethereum/post-quantum/orbit/utils/proposals';
import { fetchAllPages } from '@/utils/api-pagination';

export interface CoreSizesData {
  /** Each core size the page doesn't chart day by day, on the pace window's first and last day */
  spans: Partial<Record<CoreSize, CoreSpan>>;
  isLoading: boolean;
  error: Error | null;
}

/**
 * The cores of every size but `charted` on `from` and `to`, counted as `view` says, so the Proposals tab can show each
 * size today and project it at its own pace.
 */
export function useCoreSizes(
  charted: CoreSize,
  view: HolderView,
  from: string | null,
  to: string | null
): CoreSizesData {
  const { currentNetwork } = useNetwork();
  const network = currentNetwork?.name;
  const sizes = CORE_SIZES.filter(size => size !== charted);
  const days = from && to ? [...new Set([from, to])] : [];

  const rows = useQuery({
    queryKey: ['pq-orbit', 'core-sizes', network, sizes, days],
    queryFn: ({ signal }) =>
      fetchAllPages<FctValidatorTopNByAttributionDaily>(
        fctValidatorTopNByAttributionDailyServiceList,
        {
          query: {
            day_start_date_in_values: days.join(','),
            top_n_in_values: sizes.join(','),
            validator_count_gt: 0,
            page_size: 10_000,
          },
        },
        'fct_validator_top_n_by_attribution_daily',
        signal
      ),
    enabled: network === 'mainnet' && days.length > 0,
  });

  const spans = useMemo(() => {
    const result: Partial<Record<CoreSize, CoreSpan>> = {};
    for (const size of CORE_SIZES.filter(s => s !== charted)) {
      const sized = coreDays(
        (rows.data ?? []).filter(row => row.top_n === size),
        view
      );
      const [start, today] = [sized[0], sized.at(-1)];
      if (start && today) result[size] = { start, today };
    }
    return result;
  }, [rows.data, view, charted]);

  return {
    spans,
    isLoading: network === 'mainnet' && days.length > 0 && rows.isLoading && !rows.failureReason,
    error: rows.error ?? rows.failureReason ?? null,
  };
}
