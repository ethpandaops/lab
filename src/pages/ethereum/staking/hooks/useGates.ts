import { useQueries } from '@tanstack/react-query';

import { fctStakingProtocolFlowDailyServiceList, fctStakingProtocolRateDailyServiceList } from '@/api/sdk.gen';
import { useBounds } from '@/hooks/useBounds';
import { useNetwork } from '@/hooks/useNetwork';
import { QUERY_RETRIES, type StakingProtocol } from '@/pages/ethereum/staking/constants';
import { boundsError, covers, isIndexing, type GateState } from '@/pages/ethereum/staking/utils/staking';
import type { fetchAllPages } from '@/utils/api-pagination';
import { currentUtcDate } from '@/utils/time';

type ListFn = Parameters<typeof fetchAllPages>[0];

/** What a part of a page needs before it shows */
export interface Gate {
  /** Incremental tables its rows are built from, each with the block or time its history must reach */
  sources: Array<[table: string, start: number]>;
  /** The table the part reads; a full rebuild from whole sources has rows from `firstDay` */
  table: string;
  list: ListFn;
  /** Filters picking the part's rows, e.g. one protocol's */
  filter?: Record<string, unknown>;
  /** UTC day of the first event the table counts */
  firstDay: string;
}

/** A protocol's rate gate and, when it has onchain flows, its flows gate */
function protocolGates(protocol: StakingProtocol): { rates: Gate; flows?: Gate } {
  const filter = { protocol_eq: protocol.id };
  return {
    rates: {
      sources: protocol.rateSources,
      table: 'fct_staking_protocol_rate_daily',
      list: fctStakingProtocolRateDailyServiceList,
      filter,
      firstDay: protocol.firstRateDay,
    },
    ...(protocol.firstFlowDay && {
      flows: {
        sources: protocol.flowSources,
        table: 'fct_staking_protocol_flow_daily',
        list: fctStakingProtocolFlowDailyServiceList,
        filter,
        firstDay: protocol.firstFlowDay,
      },
    }),
  };
}

/**
 * Each gate's state. A gate is ready once lab's bounds show its sources whole and current, and its table's earliest
 * row reaches the first day: the tables are full rebuilds on a schedule, so a rebuild that ran while the sources were
 * partial starts late. It is indexing while the sources or the rebuild aren't there yet, and none off the network the
 * models run on.
 */
export function useGates(
  gates: Gate[],
  nowMs: number
): { states: GateState[]; isLoading: boolean; error: Error | null } {
  const network = useNetwork().currentNetwork?.name;
  const bounds = useBounds();
  const today = currentUtcDate(nowMs);
  const covered = gates.map(g => covers(bounds.data, g.sources, network, nowMs));
  const earliest = useQueries({
    queries: gates.map((g, i) => ({
      queryKey: ['staking', 'earliest', g.table, network, today, g.filter ?? {}],
      queryFn: async ({ signal }: { signal: AbortSignal }): Promise<string | null> => {
        const { data } = await g.list({
          query: { day_start_date_ne: '', order_by: 'day_start_date', page_size: 1, ...g.filter },
          signal,
          throwOnError: true,
        });
        const rows = (data as Record<string, Array<{ day_start_date?: string }> | undefined>)[g.table];
        return rows?.[0]?.day_start_date ?? null;
      },
      enabled: covered[i] ?? false,
      retry: QUERY_RETRIES,
    })),
  });

  const states = gates.map((g, i): GateState => {
    const first = earliest[i]?.data;
    if (covered[i] && first && first <= g.firstDay) return 'ready';
    return isIndexing(bounds.data, g.sources, network) ? 'indexing' : 'none';
  });
  return {
    states,
    isLoading: bounds.isLoading || earliest.some(q => q.isLoading),
    error: boundsError(bounds) ?? earliest.find(q => q.error)?.error ?? null,
  };
}

/** Each protocol's rate and flows gate states, in the order given; flows are `none` without onchain flows */
export function useProtocolGates(
  protocols: StakingProtocol[],
  nowMs: number
): { states: Array<{ rates: GateState; flows: GateState }>; isLoading: boolean; error: Error | null } {
  const pairs = protocols.map(protocolGates);
  const flowGates = pairs.flatMap(p => (p.flows ? [p.flows] : []));
  const { states, isLoading, error } = useGates([...pairs.map(p => p.rates), ...flowGates], nowMs);
  let flowIndex = protocols.length;
  return {
    states: pairs.map((p, i) => ({
      rates: states[i] ?? 'none',
      flows: p.flows ? (states[flowIndex++] ?? 'none') : 'none',
    })),
    isLoading,
    error,
  };
}
