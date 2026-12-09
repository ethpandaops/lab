import { useQueries } from '@tanstack/react-query';

import {
  fctBlobCountDailyServiceListOptions,
  fctBlockAccessListDailyServiceListOptions,
  fctBlockPayloadStatusDailyServiceListOptions,
  fctBuilderPerformanceDailyServiceListOptions,
  fctExecutionBlockSizeDailyServiceListOptions,
  fctExecutionGasDimensionDailyServiceListOptions,
  fctExecutionGasUsedDailyServiceListOptions,
  fctExecutionTransactionsDailyServiceListOptions,
  fctMissedSlotRateDailyServiceListOptions,
} from '@/api/@tanstack/react-query.gen';
import { useBounds } from '@/hooks/useBounds';
import { SCORECARD_TABLES, type ScorecardRows } from '@/pages/ethereum/forks/utils/scorecard';

/**
 * Each scorecard table's rows for `days`, and which tables have no rows on the network yet. Tables without rows are
 * not read. Disabled without days.
 */
export function useScorecardRows(days: string[]): {
  rows: ScorecardRows;
  missing: Set<keyof ScorecardRows>;
  isLoading: boolean;
  error: Error | null;
} {
  const bounds = useBounds();
  const query = { day_start_date_in_values: days.join(','), page_size: 10_000 };
  const has = (key: keyof ScorecardRows): boolean => !!bounds.data?.[SCORECARD_TABLES[key]];
  const enabled = (key: keyof ScorecardRows): boolean => days.length > 0 && has(key);

  const [gasUsed, transactions, missedSlots, blobs, blockSize, payloadStatus, builders, accessLists, gasDimensions] =
    useQueries({
      queries: [
        { ...fctExecutionGasUsedDailyServiceListOptions({ query }), enabled: enabled('gasUsed') },
        { ...fctExecutionTransactionsDailyServiceListOptions({ query }), enabled: enabled('transactions') },
        { ...fctMissedSlotRateDailyServiceListOptions({ query }), enabled: enabled('missedSlots') },
        { ...fctBlobCountDailyServiceListOptions({ query }), enabled: enabled('blobs') },
        { ...fctExecutionBlockSizeDailyServiceListOptions({ query }), enabled: enabled('blockSize') },
        { ...fctBlockPayloadStatusDailyServiceListOptions({ query }), enabled: enabled('payloadStatus') },
        { ...fctBuilderPerformanceDailyServiceListOptions({ query }), enabled: enabled('builders') },
        { ...fctBlockAccessListDailyServiceListOptions({ query }), enabled: enabled('accessLists') },
        { ...fctExecutionGasDimensionDailyServiceListOptions({ query }), enabled: enabled('gasDimensions') },
      ],
    });
  const all = [
    gasUsed,
    transactions,
    missedSlots,
    blobs,
    blockSize,
    payloadStatus,
    builders,
    accessLists,
    gasDimensions,
  ];

  return {
    rows: {
      gasUsed: gasUsed.data?.fct_execution_gas_used_daily ?? [],
      transactions: transactions.data?.fct_execution_transactions_daily ?? [],
      missedSlots: missedSlots.data?.fct_missed_slot_rate_daily ?? [],
      blobs: blobs.data?.fct_blob_count_daily ?? [],
      blockSize: blockSize.data?.fct_execution_block_size_daily ?? [],
      payloadStatus: payloadStatus.data?.fct_block_payload_status_daily ?? [],
      builders: builders.data?.fct_builder_performance_daily ?? [],
      accessLists: accessLists.data?.fct_block_access_list_daily ?? [],
      gasDimensions: gasDimensions.data?.fct_execution_gas_dimension_daily ?? [],
    },
    missing: new Set((Object.keys(SCORECARD_TABLES) as (keyof ScorecardRows)[]).filter(key => !has(key))),
    isLoading: bounds.isPending || all.some(q => q.isLoading),
    error: (all.find(q => q.error)?.error as Error | undefined) ?? null,
  };
}
