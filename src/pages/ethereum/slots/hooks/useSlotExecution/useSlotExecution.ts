import { useQuery } from '@tanstack/react-query';

import {
  fctBlockAccessListDailyServiceListOptions,
  fctExecutionBlockHeadServiceListOptions,
  fctExecutionTransactionHeadServiceListOptions,
  fctSlotSummaryServiceListOptions,
  intBlockAccessListParallelismServiceListOptions,
  intBlockGasDimensionServiceListOptions,
  intBlockTransactionSummaryServiceListOptions,
} from '@/api/@tanstack/react-query.gen';
import type {
  FctBlockAccessListDaily,
  FctBlockHead,
  IntBlockAccessListParallelism,
  IntBlockGasDimension,
} from '@/api/types.gen';
import { useBounds } from '@/hooks/useBounds';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';
import { toUtcDate } from '@/utils/time';

const MICROS = 1_000_000;

/** Blocks back from the newest that the head table is searched for one the slot summary doesn't have yet */
const HEAD_BLOCKS = 1_800;

/** The slot's execution block */
interface SlotBlock {
  number: number;
  /** Null until Lab has seen the block's header */
  gasUsed: number | null;
  gasLimit: number | null;
}

/** One transaction of the block, in block order */
export interface SlotTransaction {
  hash: string;
  index: number;
  gasUsed: number;
  failed: boolean;
}

/**
 * A read about the block: not covered by the network, still to be processed, loading, failed, or its value; `null`
 * is a block the table covers but has nothing for
 */
export type Read<T> =
  | { state: 'absent' | 'pending' | 'loading' }
  | { state: 'error'; error: Error }
  | { state: 'ready'; value: T | null };

export interface SlotExecution {
  /** `null` for a slot that settled without an execution block */
  block: Read<SlotBlock>;
  gas: Read<IntBlockGasDimension>;
  accessList: Read<IntBlockAccessListParallelism>;
  transactions: Read<SlotTransaction[]>;
  /** The access lists of the block's UTC day, to compare against */
  day: FctBlockAccessListDaily | undefined;
}

interface QueryLike<T> {
  data: T | undefined;
  error: unknown;
}

/** What a query over a table keyed by block number says of `block`, given the block numbers the table covers */
function readOf<T>(
  table: { min: number; max: number } | undefined,
  block: number | undefined,
  query: QueryLike<T | null>
): Read<T> {
  if (!table || (block !== undefined && block < table.min)) return { state: 'absent' };
  if (block === undefined) return { state: 'loading' };
  if (block > table.max) return { state: 'pending' };
  if (query.error) return { state: 'error', error: query.error as Error };
  return query.data === undefined ? { state: 'loading' } : { state: 'ready', value: query.data };
}

/**
 * The slot's execution block with its gas split, access list and transactions. Before Gloas the beacon block carries
 * its execution block. A Gloas beacon block doesn't, so it comes from the slot summary, or, until that reaches the
 * slot, from the blocks seen at head around it. Rows are checked against the slot's time, and the traced transactions,
 * which carry none, are left out for an orphaned block, so it never shows the figures of the block that took its height.
 */
export function useSlotExecution({
  slotTimestamp,
  isGloas,
  isOrphaned,
  beaconBlock,
}: {
  slotTimestamp: number;
  isGloas: boolean;
  isOrphaned: boolean;
  /** The beacon block, which carries its execution block before Gloas */
  beaconBlock: FctBlockHead | undefined;
}): SlotExecution {
  const { data: bounds, isPending: boundsPending } = useBounds();
  const lookUp = isGloas && slotTimestamp > 0 && !!bounds;

  const summary = useQuery({
    ...fctSlotSummaryServiceListOptions({ query: { slot_start_date_time_eq: slotTimestamp, page_size: 1 } }),
    enabled: lookUp && !!bounds.fct_slot_summary && slotTimestamp <= bounds.fct_slot_summary.max,
    retry: GLAMSTERDAM_RETRY,
    select: data => data.fct_slot_summary?.[0] ?? null,
  });
  const headTable = bounds?.fct_execution_block_head;
  const searchHead = lookUp && !!headTable && !summary.isLoading && !summary.data;
  const atHead = useQuery({
    ...fctExecutionBlockHeadServiceListOptions({
      query: {
        block_number_gte: Math.max(0, (Math.floor((headTable?.max ?? 0) / HEAD_BLOCKS) - 1) * HEAD_BLOCKS),
        block_date_time_eq: slotTimestamp,
        page_size: 1,
      },
    }),
    enabled: searchHead,
    retry: GLAMSTERDAM_RETRY,
    select: data => data.fct_execution_block_head?.[0] ?? null,
  });

  const found: SlotBlock | null = !isGloas
    ? beaconBlock?.execution_payload_block_number
      ? {
          number: beaconBlock.execution_payload_block_number,
          gasUsed: beaconBlock.execution_payload_gas_used ?? null,
          gasLimit: beaconBlock.execution_payload_gas_limit ?? null,
        }
      : null
    : summary.data?.block_number
      ? {
          number: summary.data.block_number,
          gasUsed: summary.data.gas_used ?? null,
          gasLimit: summary.data.gas_limit ?? null,
        }
      : atHead.data?.block_number
        ? {
            number: atHead.data.block_number,
            gasUsed: atHead.data.gas_used ?? null,
            gasLimit: atHead.data.gas_limit ?? null,
          }
        : null;
  const number = found?.number;
  const lookUpError = summary.error ?? atHead.error;
  const block = ((): SlotExecution['block'] => {
    if (found || !isGloas || summary.data) return { state: 'ready', value: found };
    if (boundsPending || summary.isLoading || (searchHead && atHead.isLoading)) return { state: 'loading' };
    return lookUpError ? { state: 'error', error: lookUpError as Error } : { state: 'pending' };
  })();

  const covers = (table: string): boolean =>
    !!number && !!bounds?.[table] && number >= bounds[table].min && number <= bounds[table].max;

  const gas = useQuery({
    ...intBlockGasDimensionServiceListOptions({ query: { block_number_eq: number } }),
    enabled: covers('int_block_gas_dimension'),
    retry: GLAMSTERDAM_RETRY,
    select: data => data.int_block_gas_dimension?.find(row => row.block_date_time === slotTimestamp * MICROS) ?? null,
  });
  const accessList = useQuery({
    ...intBlockAccessListParallelismServiceListOptions({ query: { block_number_eq: number } }),
    enabled: covers('int_block_access_list_parallelism'),
    retry: GLAMSTERDAM_RETRY,
    select: data =>
      data.int_block_access_list_parallelism?.find(row => row.block_date_time === slotTimestamp * MICROS) ?? null,
  });
  const day = useQuery({
    ...fctBlockAccessListDailyServiceListOptions({
      query: { day_start_date_in_values: toUtcDate(slotTimestamp), page_size: 1 },
    }),
    enabled: !!accessList.data,
    retry: GLAMSTERDAM_RETRY,
    select: data => data.fct_block_access_list_daily?.[0],
  });

  // Blocks seen at head carry their transactions within seconds; older ones have them once traced
  const headTransactions = bounds?.fct_execution_transaction_head;
  const fromHead = !!number && !!headTransactions && number >= headTransactions.min;
  const seenTransactions = useQuery({
    ...fctExecutionTransactionHeadServiceListOptions({
      query: { block_number_eq: number, block_date_time_eq: slotTimestamp, page_size: 10_000 },
    }),
    enabled: fromHead && covers('fct_execution_transaction_head'),
    retry: GLAMSTERDAM_RETRY,
    // Without receipts there is no gas or outcome to show
    select: (data): SlotTransaction[] | null =>
      data.fct_execution_transaction_head?.some(row => row.gas_used == null || row.success == null)
        ? null
        : (data.fct_execution_transaction_head ?? []).map(row => ({
            hash: row.transaction_hash ?? '',
            index: row.transaction_index ?? 0,
            gasUsed: row.gas_used ?? 0,
            failed: row.success === false,
          })),
  });
  const tracedTransactions = useQuery({
    ...intBlockTransactionSummaryServiceListOptions({ query: { block_number_eq: number, page_size: 10_000 } }),
    enabled: !fromHead && !isOrphaned && covers('int_block_transaction_summary'),
    retry: GLAMSTERDAM_RETRY,
    select: (data): SlotTransaction[] =>
      (data.int_block_transaction_summary ?? []).map(row => ({
        hash: row.transaction_hash ?? '',
        index: row.transaction_index ?? 0,
        gasUsed: row.receipt_gas_used ?? 0,
        failed: !!row.has_errors,
      })),
  });

  const known =
    block.state === 'ready' && !block.value
      ? { state: 'absent' as const }
      : block.state === 'pending' || block.state === 'error'
        ? { state: 'pending' as const }
        : undefined;
  return {
    block,
    gas: known ?? readOf(bounds?.int_block_gas_dimension, number, gas),
    accessList: known ?? readOf(bounds?.int_block_access_list_parallelism, number, accessList),
    transactions:
      known ??
      (fromHead
        ? readOf(headTransactions, number, seenTransactions)
        : isOrphaned
          ? { state: 'absent' }
          : readOf(bounds?.int_block_transaction_summary, number, tracedTransactions)),
    day: day.data,
  };
}
