import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { FctSlotPayloadOutcome } from '@/api';
import { fctSlotPayloadOutcomeServiceListQueryKey } from '@/api/@tanstack/react-query.gen';
import { fctSlotPayloadOutcomeServiceList } from '@/api/sdk.gen';
import { useTableBounds } from '@/hooks/useBounds';
import { useNetwork } from '@/hooks/useNetwork';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';
import { SECONDS_PER_SLOT, slotToTimestamp } from '@/utils/beacon';
import { payloadOutcome, type PayloadOutcome } from '@/utils/epbs';

export interface PayloadOutcomes {
  /** No outcome table on the network (or no bounds yet), loading, failed before any rows loaded, or loaded */
  state: 'missing' | 'loading' | 'error' | 'ready';
  /** Each slot's newest row */
  outcomes: Map<number, FctSlotPayloadOutcome>;
  /** The first slot the table holds; earlier slots have no outcome */
  coveredFrom: number;
  /** The first slot past the loaded rows' coverage; slots from here on are pending */
  pendingFrom: number;
}

const TABLE = 'fct_slot_payload_outcome';
const NO_OUTCOMES = new Map<number, FctSlotPayloadOutcome>();

interface CoveredRows {
  rows: FctSlotPayloadOutcome[];
  /** The exclusive end, as a slot start time, the read covered */
  coveredTo: number;
}

interface CoveredOutcomes {
  outcomes: Map<number, FctSlotPayloadOutcome>;
  coveredTo: number;
}

/** Keep the newest version of each slot until ClickHouse merges the older ones away. */
function newestBySlot({ rows, coveredTo }: CoveredRows): CoveredOutcomes {
  const outcomes = new Map<number, FctSlotPayloadOutcome>();
  for (const row of rows) {
    if (row.slot === undefined) continue;
    const prior = outcomes.get(row.slot);
    if (!prior || (row.updated_date_time ?? 0) >= (prior.updated_date_time ?? 0)) outcomes.set(row.slot, row);
  }
  return { outcomes, coveredTo };
}

/** A slot's outcome: undefined before the table starts, Pending past the loaded coverage */
export function outcomeAt(payloads: PayloadOutcomes, slot: number): PayloadOutcome | undefined {
  if (payloads.state !== 'ready' || slot < payloads.coveredFrom) return undefined;
  return payloadOutcome(payloads.outcomes.get(slot)?.payload_outcome, slot >= payloads.pendingFrom);
}

/**
 * Final payload outcomes for `count` slots from `startSlot`, at most 64 epochs. Reads only as far as the outcome
 * table reaches, and reads again as it advances, so a slot is pending until a read covering it has loaded. Networks
 * without the table read nothing.
 */
export function usePayloadOutcomes(startSlot: number, count: number, enabled = true): PayloadOutcomes {
  const { currentNetwork } = useNetwork();
  const genesis = currentNetwork?.genesis_time ?? 0;
  const bounds = useTableBounds(TABLE).data;
  const start = slotToTimestamp(startSlot, genesis);
  const coveredTo = bounds ? Math.min(bounds.max, slotToTimestamp(startSlot + count, genesis)) : start;
  const read = {
    query: {
      slot_start_date_time_gte: start,
      slot_start_date_time_lt: coveredTo,
      page_size: 10_000,
      order_by: 'slot_start_date_time asc',
    },
  };
  const query = useQuery({
    queryKey: fctSlotPayloadOutcomeServiceListQueryKey(read),
    queryFn: async ({ signal }): Promise<CoveredRows> => {
      const { data } = await fctSlotPayloadOutcomeServiceList({ ...read, signal, throwOnError: true });
      return { rows: data.fct_slot_payload_outcome ?? [], coveredTo };
    },
    retry: GLAMSTERDAM_RETRY,
    enabled: enabled && !!currentNetwork && !!bounds && count > 0 && coveredTo > start,
    // Keep the last read of this window while a wider one loads; another window's rows would read as unknown
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[0].query?.slot_start_date_time_gte === start ? previous : undefined,
    select: newestBySlot,
  });

  const state: PayloadOutcomes['state'] = !bounds
    ? 'missing'
    : query.data
      ? 'ready'
      : query.isError
        ? 'error'
        : query.isLoading
          ? 'loading'
          : 'ready';
  const coveredFrom = bounds ? Math.ceil((bounds.min - genesis) / SECONDS_PER_SLOT) : startSlot;
  const pendingFrom = query.data ? Math.ceil((query.data.coveredTo - genesis) / SECONDS_PER_SLOT) : startSlot;
  const outcomes = query.data?.outcomes ?? NO_OUTCOMES;
  return useMemo(() => ({ state, outcomes, coveredFrom, pendingFrom }), [state, outcomes, coveredFrom, pendingFrom]);
}
