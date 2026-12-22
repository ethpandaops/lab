import { useQuery } from '@tanstack/react-query';

import {
  fctBlockProposalByEntityDailyServiceList,
  fctBlockProposerByEntityServiceList,
  fctSlotPayloadOutcomeServiceList,
} from '@/api/sdk.gen';
import type { FctBlockProposalByEntityDaily, FctBlockProposerByEntity, FctSlotPayloadOutcome } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';

const DAY = 86_400;
const PAGE_SIZE = 10_000;

/** Slot times one request names, to keep its URL short */
const SLOTS_PER_REQUEST = 200;

export interface SelfBuiltEmpties {
  /** The proposer of each self-built block left empty */
  proposers: FctBlockProposerByEntity[];
  /** Daily proposals of the operators with one */
  proposals: FctBlockProposalByEntityDaily[];
}

/**
 * The self-built blocks of `days` whose payload never made it on chain, with who proposed each, and every proposal of
 * those operators over the same days. Disabled without days.
 */
export function useSelfBuiltEmpties(days: string[]): {
  data: SelfBuiltEmpties | undefined;
  isLoading: boolean;
  error: Error | null;
} {
  const network = useNetwork().currentNetwork?.name;
  const { data, isLoading, error } = useQuery({
    queryKey: ['builders', 'self-built-empties', network, days[0], days.at(-1)],
    queryFn: async ({ signal }): Promise<SelfBuiltEmpties> => {
      const start = (day: string | undefined): number => Date.parse(`${day}T00:00:00Z`) / 1000;
      const empties = await fetchAllPages<FctSlotPayloadOutcome>(
        fctSlotPayloadOutcomeServiceList,
        {
          query: {
            slot_start_date_time_gte: start(days[0]),
            slot_start_date_time_lt: start(days.at(-1)) + DAY,
            payload_outcome_eq: 'empty',
            is_self_build_eq: true,
            order_by: 'slot_start_date_time asc',
            page_size: PAGE_SIZE,
          },
        },
        'fct_slot_payload_outcome',
        signal
      );
      const times = [...new Set(empties.map(slot => slot.slot_start_date_time))];
      const chunks = Array.from({ length: Math.ceil(times.length / SLOTS_PER_REQUEST) }, (_, i) =>
        times.slice(i * SLOTS_PER_REQUEST, (i + 1) * SLOTS_PER_REQUEST)
      );
      const rows = await Promise.all(
        chunks.map(chunk =>
          fetchAllPages<FctBlockProposerByEntity>(
            fctBlockProposerByEntityServiceList,
            { query: { slot_start_date_time_in_values: chunk.join(','), page_size: PAGE_SIZE } },
            'fct_block_proposer_by_entity',
            signal
          )
        )
      );
      const proposers = [...new Map(rows.flat().map(row => [row.slot, row])).values()];
      const operators = [...new Set(proposers.map(row => row.operator_organisation ?? 'unknown'))].sort();
      const proposals = operators.length
        ? await fetchAllPages<FctBlockProposalByEntityDaily>(
            fctBlockProposalByEntityDailyServiceList,
            {
              query: {
                day_start_date_in_values: days.join(','),
                operator_organisation_in_values: operators.join(','),
                order_by: 'day_start_date asc, organisation asc, operator_organisation asc',
                page_size: PAGE_SIZE,
              },
            },
            'fct_block_proposal_by_entity_daily',
            signal
          )
        : [];
      return { proposers, proposals };
    },
    enabled: !!network && days.length > 0,
    retry: GLAMSTERDAM_RETRY,
  });
  return { data, isLoading, error };
}
