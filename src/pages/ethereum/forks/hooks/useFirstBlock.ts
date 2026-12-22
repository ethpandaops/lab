import { useQuery } from '@tanstack/react-query';

import {
  fctAttestationCorrectnessCanonicalServiceList,
  fctAttestationFirstSeenChunked50MsServiceList,
  fctBlockFirstSeenByNodeServiceList,
  fctHeadFirstSeenByNodeServiceList,
  fctSlotPayloadOutcomeServiceList,
} from '@/api/sdk.gen';
import type {
  FctAttestationCorrectnessCanonical,
  FctAttestationFirstSeenChunked50Ms,
  FctBlockFirstSeenByNode,
  FctHeadFirstSeenByNode,
} from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { SECONDS_PER_SLOT } from '@/utils/beacon';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';

/** Slots after the fork to look for its first block in */
const SEARCH_SLOTS = 64;

export interface FirstBlock {
  slot: number;
  blockRoot: string;
  /** The chain's count of the slot's votes, and of the slot before it */
  votes: FctAttestationCorrectnessCanonical | undefined;
  votesBefore: FctAttestationCorrectnessCanonical | undefined;
  votesSeen: FctAttestationFirstSeenChunked50Ms[];
  heads: FctHeadFirstSeenByNode[];
  arrivals: FctBlockFirstSeenByNode[];
}

/**
 * The first canonical block from the fork on, with how its slot's validators voted and when nodes saw it and took it as
 * head. `data` is null when the fork's first two epochs have no block, or their outcomes aren't in yet.
 */
export function useFirstBlock(forkTime: number): {
  data: FirstBlock | null | undefined;
  isLoading: boolean;
  error: Error | null;
} {
  const network = useNetwork().currentNetwork?.name;
  const { data, isLoading, error } = useQuery({
    queryKey: ['forks', 'first-block', network, forkTime],
    queryFn: async ({ signal }): Promise<FirstBlock | null> => {
      const { data: outcomes } = await fctSlotPayloadOutcomeServiceList({
        query: {
          slot_start_date_time_gte: forkTime,
          slot_start_date_time_lt: forkTime + SEARCH_SLOTS * SECONDS_PER_SLOT,
          proposal_status_eq: 'canonical',
          order_by: 'slot_start_date_time asc',
          page_size: 1,
        },
        signal,
        throwOnError: true,
      });
      const first = outcomes.fct_slot_payload_outcome?.[0];
      if (!first?.block_root || first.slot === undefined || first.slot_start_date_time === undefined) return null;
      const time = first.slot_start_date_time;
      const ofBlock = { slot_start_date_time_eq: time, block_root_eq: first.block_root, page_size: 10_000 };
      const [votes, votesSeen, heads, arrivals] = await Promise.all([
        fctAttestationCorrectnessCanonicalServiceList({
          query: { slot_start_date_time_gte: time - SECONDS_PER_SLOT, slot_start_date_time_lte: time, page_size: 10 },
          signal,
          throwOnError: true,
        }),
        fctAttestationFirstSeenChunked50MsServiceList({
          query: { slot_start_date_time_eq: time, page_size: 10_000 },
          signal,
          throwOnError: true,
        }),
        fctHeadFirstSeenByNodeServiceList({ query: ofBlock, signal, throwOnError: true }),
        fctBlockFirstSeenByNodeServiceList({
          query: { ...ofBlock, source_eq: 'beacon_api_eth_v1_events_block_gossip' },
          signal,
          throwOnError: true,
        }),
      ]);
      const votesAt = (at: number): FctAttestationCorrectnessCanonical | undefined =>
        votes.data.fct_attestation_correctness_canonical?.find(row => row.slot_start_date_time === at);
      return {
        slot: first.slot,
        blockRoot: first.block_root,
        votes: votesAt(time),
        votesBefore: votesAt(time - SECONDS_PER_SLOT),
        votesSeen: votesSeen.data.fct_attestation_first_seen_chunked_50ms ?? [],
        heads: heads.data.fct_head_first_seen_by_node ?? [],
        arrivals: arrivals.data.fct_block_first_seen_by_node ?? [],
      };
    },
    enabled: !!network,
    retry: GLAMSTERDAM_RETRY,
  });
  return { data, isLoading, error };
}
