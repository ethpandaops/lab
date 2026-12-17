import { useQueries, useQuery } from '@tanstack/react-query';
import {
  fctBlockHeadServiceListOptions,
  fctBlockServiceListOptions,
  fctBlockProposerServiceListOptions,
  fctBlockMevServiceListOptions,
  fctBlockBlobCountServiceListOptions,
  fctBlockFirstSeenByNodeServiceListOptions,
  fctHeadFirstSeenByNodeServiceListOptions,
  fctBlockBlobFirstSeenByNodeServiceListOptions,
  fctBlockDataColumnSidecarFirstSeenByNodeServiceListOptions,
  fctAttestationFirstSeenChunked50MsServiceListOptions,
  fctAttestationCorrectnessServiceListOptions,
  fctAttestationCorrectnessHeadServiceListOptions,
  fctAttestationLivenessByEntityServiceListOptions,
  fctAttestationLivenessByEntityHeadServiceListOptions,
  fctMevBidHighestValueByBuilderChunked50MsServiceListOptions,
  fctMevBidCountByRelayServiceListOptions,
  fctMevBidCountByBuilderServiceListOptions,
  intBeaconCommitteeHeadServiceListOptions,
  fctPreparedBlockServiceListOptions,
  fctBlockProposerEntityServiceListOptions,
} from '@/api/@tanstack/react-query.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { slotToTimestamp } from '@/utils/beacon';
import type { SlotTableCoverage } from '@/pages/ethereum/slots/hooks/useSlotTableCoverage';
import type {
  FctBlock,
  FctBlockHead,
  FctBlockProposer,
  FctBlockMev,
  FctBlockBlobCount,
  FctBlockFirstSeenByNode,
  FctHeadFirstSeenByNode,
  FctBlockBlobFirstSeenByNode,
  FctBlockDataColumnSidecarFirstSeenByNode,
  FctAttestationFirstSeenChunked50Ms,
  FctAttestationCorrectness,
  FctAttestationLivenessByEntity,
  FctMevBidHighestValueByBuilderChunked50Ms,
  FctMevBidCountByRelay,
  FctMevBidCountByBuilder,
  IntBeaconCommitteeHead,
  FctPreparedBlock,
  FctBlockProposerEntity,
} from '@/api/types.gen';

interface MissedAttestationEntity {
  entity: string;
  count: number;
}

export interface SlotDetailData {
  blockHead: FctBlockHead[];
  /** All blocks for the slot (including orphaned/reorged blocks) */
  block: FctBlock[];
  /** Whether this slot data is for an orphaned (reorged) block */
  isOrphaned: boolean;
  blockProposer: FctBlockProposer[];
  blockMev: FctBlockMev[];
  blobCount: FctBlockBlobCount[];
  blockPropagation: FctBlockFirstSeenByNode[];
  /** Head (chain import complete) propagation data - when nodes updated their head */
  headPropagation: FctHeadFirstSeenByNode[];
  blobPropagation: FctBlockBlobFirstSeenByNode[];
  dataColumnPropagation: FctBlockDataColumnSidecarFirstSeenByNode[];
  attestations: FctAttestationFirstSeenChunked50Ms[];
  /** From the settled table when it covers the slot, otherwise from head */
  attestationCorrectness: FctAttestationCorrectness[];
  /** From the settled table when it covers the slot, otherwise from head */
  attestationLiveness: FctAttestationLivenessByEntity[];
  /** The 10 entities with the most missed attestations */
  missedAttestations: MissedAttestationEntity[];
  /** Missed attestations across every entity */
  totalMissedAttestations: number;
  mevBidding: FctMevBidHighestValueByBuilderChunked50Ms[];
  relayBids: FctMevBidCountByRelay[];
  builderBids: FctMevBidCountByBuilder[];
  committees: IntBeaconCommitteeHead[];
  preparedBlocks: FctPreparedBlock[];
  proposerEntity: FctBlockProposerEntity[];
  votedForBlocks: FctBlockHead[];
}

/**
 * Raw API data for SlotProgressTimeline integration.
 * Extracted from arrays for easier consumption.
 */
interface SlotDetailRawApiData {
  blockHead?: FctBlockHead;
  blockProposer?: FctBlockProposer;
  blockMev?: FctBlockMev;
  blockPropagation: FctBlockFirstSeenByNode[];
  attestations: FctAttestationFirstSeenChunked50Ms[];
  committees: IntBeaconCommitteeHead[];
  mevBidding: FctMevBidHighestValueByBuilderChunked50Ms[];
  relayBids: FctMevBidCountByRelay[];
}

export interface UseSlotDetailDataResult {
  data: SlotDetailData | null;
  rawApiData: SlotDetailRawApiData | null;
  isLoading: boolean;
  error: Error | null;
}

/**
 * Rows of a slot's latest model run. Each run rewrites the chunks it has votes in but leaves earlier rows for chunks
 * that are now empty, so a vote whose first sighting moved to an earlier chunk would be counted twice.
 */
function latestRun<T extends { updated_date_time?: number }>(rows: T[]): T[] {
  const latest = Math.max(...rows.map(row => row.updated_date_time ?? 0));
  return rows.filter(row => (row.updated_date_time ?? 0) === latest);
}

/**
 * Hook to fetch all data for a slot detail page.
 * Fetches data from multiple endpoints in parallel for a given slot.
 *
 * @param slot - The slot number to fetch data for
 * @param coverage - Which attestation tables to read for the slot, from useSlotTableCoverage
 * @returns Object containing all slot data, loading state, and error state
 */
export function useSlotDetailData(slot: number, coverage: SlotTableCoverage): UseSlotDetailDataResult {
  const { currentNetwork } = useNetwork();

  // Convert slot to timestamp for querying
  const slotTimestamp = currentNetwork ? slotToTimestamp(slot, currentNetwork.genesis_time) : 0;
  const attestationEnabled = !!currentNetwork && slotTimestamp > 0 && !coverage.isLoading;
  const { settled } = coverage;

  const queries = useQueries({
    queries: [
      // Block head data (canonical blocks only)
      {
        ...fctBlockHeadServiceListOptions({
          query: {
            slot_start_date_time_eq: slotTimestamp,
          },
        }),
        enabled: !!currentNetwork && slotTimestamp > 0,
      },
      // All block data (including orphaned/reorged blocks)
      {
        ...fctBlockServiceListOptions({
          query: {
            slot_start_date_time_eq: slotTimestamp,
          },
        }),
        enabled: !!currentNetwork && slotTimestamp > 0,
      },
      // Block proposer data
      {
        ...fctBlockProposerServiceListOptions({
          query: {
            slot_start_date_time_eq: slotTimestamp,
          },
        }),
        enabled: !!currentNetwork && slotTimestamp > 0,
      },
      // MEV data
      {
        ...fctBlockMevServiceListOptions({
          query: {
            slot_start_date_time_eq: slotTimestamp,
          },
        }),
        enabled: !!currentNetwork && slotTimestamp > 0,
      },
      // Blob count data
      {
        ...fctBlockBlobCountServiceListOptions({
          query: {
            slot_start_date_time_eq: slotTimestamp,
          },
        }),
        enabled: !!currentNetwork && slotTimestamp > 0,
      },
      // Block propagation data
      {
        ...fctBlockFirstSeenByNodeServiceListOptions({
          query: {
            slot_start_date_time_eq: slotTimestamp,
            page_size: 10000,
          },
        }),
        enabled: !!currentNetwork && slotTimestamp > 0,
      },
      // Head propagation data (when chain head updated after import)
      {
        ...fctHeadFirstSeenByNodeServiceListOptions({
          query: {
            slot_start_date_time_eq: slotTimestamp,
            page_size: 10000,
          },
        }),
        enabled: !!currentNetwork && slotTimestamp > 0,
      },
      // Blob propagation data (pre-Fulu, but always fetch to handle edge cases)
      {
        ...fctBlockBlobFirstSeenByNodeServiceListOptions({
          query: {
            slot_start_date_time_eq: slotTimestamp,
            page_size: 10000,
          },
        }),
        enabled: !!currentNetwork && slotTimestamp > 0,
      },
      // Data column propagation data (Fulu+, but always fetch to handle edge cases)
      {
        ...fctBlockDataColumnSidecarFirstSeenByNodeServiceListOptions({
          query: {
            slot_start_date_time_eq: slotTimestamp,
            page_size: 10000,
          },
        }),
        enabled: !!currentNetwork && slotTimestamp > 0,
      },
      // Attestation data
      {
        ...fctAttestationFirstSeenChunked50MsServiceListOptions({
          query: {
            slot_start_date_time_eq: slotTimestamp,
            page_size: 10000,
          },
        }),
        enabled: !!currentNetwork && slotTimestamp > 0,
      },
      // Attestation correctness data (settled)
      {
        ...fctAttestationCorrectnessServiceListOptions({
          query: {
            slot_start_date_time_eq: slotTimestamp,
          },
        }),
        enabled: attestationEnabled && settled.fct_attestation_correctness,
      },
      // Attestation correctness data (head, for slots the settled table doesn't cover yet)
      {
        ...fctAttestationCorrectnessHeadServiceListOptions({
          query: {
            slot_start_date_time_eq: slotTimestamp,
          },
        }),
        enabled: attestationEnabled && !settled.fct_attestation_correctness,
      },
      // MEV bidding timeline data
      {
        ...fctMevBidHighestValueByBuilderChunked50MsServiceListOptions({
          query: {
            slot_start_date_time_eq: slotTimestamp,
            page_size: 10000,
          },
        }),
        enabled: !!currentNetwork && slotTimestamp > 0,
      },
      // Committee data
      {
        ...intBeaconCommitteeHeadServiceListOptions({
          query: {
            slot_start_date_time_eq: slotTimestamp,
          },
        }),
        enabled: !!currentNetwork && slotTimestamp > 0,
      },
      // Prepared blocks data
      {
        ...fctPreparedBlockServiceListOptions({
          query: {
            slot_start_date_time_eq: slotTimestamp,
            page_size: 10000,
          },
        }),
        enabled: !!currentNetwork && slotTimestamp > 0,
      },
      // MEV relay bid count data
      {
        ...fctMevBidCountByRelayServiceListOptions({
          query: {
            slot_start_date_time_eq: slotTimestamp,
          },
        }),
        enabled: !!currentNetwork && slotTimestamp > 0,
      },
      // MEV builder bid count data
      {
        ...fctMevBidCountByBuilderServiceListOptions({
          query: {
            slot_start_date_time_eq: slotTimestamp,
          },
        }),
        enabled: !!currentNetwork && slotTimestamp > 0,
      },
      // Proposer entity data
      {
        ...fctBlockProposerEntityServiceListOptions({
          query: {
            slot_start_date_time_eq: slotTimestamp,
          },
        }),
        enabled: !!currentNetwork && slotTimestamp > 0,
      },
      // Attestation liveness by entity data (settled)
      {
        ...fctAttestationLivenessByEntityServiceListOptions({
          query: {
            slot_start_date_time_eq: slotTimestamp,
            page_size: 10000,
          },
        }),
        enabled: attestationEnabled && settled.fct_attestation_liveness_by_entity,
      },
      // Block head data for voted-for blocks (slot-65 to slot range)
      {
        ...fctBlockHeadServiceListOptions({
          query: {
            slot_gte: slot - 65,
            slot_lte: slot,
            page_size: 100,
          },
        }),
        enabled: !!currentNetwork && slot > 0,
      },
    ],
  });

  // Attestation liveness by entity data (head, for slots the settled table doesn't cover yet). Outside useQueries,
  // whose result types stop resolving past 20 queries.
  const livenessHeadQuery = useQuery({
    ...fctAttestationLivenessByEntityHeadServiceListOptions({
      query: {
        slot_start_date_time_eq: slotTimestamp,
        page_size: 10000,
      },
    }),
    enabled: attestationEnabled && !settled.fct_attestation_liveness_by_entity,
  });

  // Check if any query is loading
  const isLoading = coverage.isLoading || livenessHeadQuery.isLoading || queries.some(query => query.isLoading);

  // Get first error if any
  const error = ((queries.find(query => query.error)?.error ?? livenessHeadQuery.error) as Error) || null;

  // If still loading or has error, return early
  if (isLoading || error) {
    return {
      data: null,
      rawApiData: null,
      isLoading,
      error,
    };
  }

  // Process attestation liveness data to get top 10 missed attestations
  const attestationLivenessData: FctAttestationLivenessByEntity[] =
    (settled.fct_attestation_liveness_by_entity
      ? queries[18].data?.fct_attestation_liveness_by_entity
      : livenessHeadQuery.data?.fct_attestation_liveness_by_entity_head) ?? [];
  const totalMissedAttestations = attestationLivenessData.reduce((sum, record) => sum + (record.missed_count ?? 0), 0);

  // Sum each entity's operator organisations, then sort by missed count and get top 10
  const missedByEntity = new Map<string, number>();
  for (const record of attestationLivenessData) {
    const entity = record.organisation || 'unknown';
    missedByEntity.set(entity, (missedByEntity.get(entity) ?? 0) + (record.missed_count ?? 0));
  }
  const missedAttestations: MissedAttestationEntity[] = [...missedByEntity]
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([entity, count]) => ({ entity, count }));

  // Get block data from both sources
  const rawBlockHeadData = queries[0].data?.fct_block_head ?? [];
  const rawAllBlockData = queries[1].data?.fct_block ?? [];

  // Both fct_block_head and fct_block can return multiple rows for a slot when
  // a fork produces a competing block (canonical + orphaned). Sort canonical
  // first so all downstream consumers using [0] pick the canonical row.
  // FctBlockHead lacks a status field, so we identify its canonical row by
  // matching block_root against the canonical row in fct_block.
  const canonicalBlock = rawAllBlockData.find(b => b.status === 'canonical');
  const allBlockData = [...rawAllBlockData].sort((a, b) => {
    if (a.status === 'canonical' && b.status !== 'canonical') return -1;
    if (b.status === 'canonical' && a.status !== 'canonical') return 1;
    return 0;
  });
  const blockHeadData = canonicalBlock
    ? [...rawBlockHeadData].sort((a, b) => {
        if (a.block_root === canonicalBlock.block_root) return -1;
        if (b.block_root === canonicalBlock.block_root) return 1;
        return 0;
      })
    : rawBlockHeadData;

  // Determine if this is an orphaned block:
  // - No canonical block head exists, but we have block data from the all-blocks table
  // - Or we have block data with status "orphaned"
  const isOrphaned = !canonicalBlock && allBlockData.length > 0 && allBlockData.some(b => b.status === 'orphaned');

  // Combine all data
  // Query indices (0-indexed):
  // 0: fct_block_head (canonical)
  // 1: fct_block (all blocks including orphaned)
  // 2: fct_block_proposer
  // 3: fct_block_mev
  // 4: fct_block_blob_count
  // 5: fct_block_first_seen_by_node
  // 6: fct_head_first_seen_by_node (head updated after import)
  // 7: fct_block_blob_first_seen_by_node (pre-Fulu)
  // 8: fct_block_data_column_sidecar_first_seen_by_node (Fulu+)
  // 9: fct_attestation_first_seen_chunked_50ms
  // 10: fct_attestation_correctness (settled)
  // 11: fct_attestation_correctness_head
  // 12: fct_mev_bid_highest_value_by_builder_chunked_50ms
  // 13: int_beacon_committee_head
  // 14: fct_prepared_block
  // 15: fct_mev_bid_count_by_relay
  // 16: fct_mev_bid_count_by_builder
  // 17: fct_block_proposer_entity
  // 18: fct_attestation_liveness_by_entity (settled)
  // 19: fct_block_head (voted-for blocks)
  const data: SlotDetailData = {
    blockHead: blockHeadData,
    block: allBlockData,
    isOrphaned,
    blockProposer: queries[2].data?.fct_block_proposer ?? [],
    blockMev: queries[3].data?.fct_block_mev ?? [],
    blobCount: queries[4].data?.fct_block_blob_count ?? [],
    blockPropagation: queries[5].data?.fct_block_first_seen_by_node ?? [],
    headPropagation: queries[6].data?.fct_head_first_seen_by_node ?? [],
    blobPropagation: queries[7].data?.fct_block_blob_first_seen_by_node ?? [],
    dataColumnPropagation: queries[8].data?.fct_block_data_column_sidecar_first_seen_by_node ?? [],
    attestations: latestRun(queries[9].data?.fct_attestation_first_seen_chunked_50ms ?? []),
    attestationCorrectness:
      (settled.fct_attestation_correctness
        ? queries[10].data?.fct_attestation_correctness
        : queries[11].data?.fct_attestation_correctness_head) ?? [],
    attestationLiveness: attestationLivenessData,
    missedAttestations,
    totalMissedAttestations,
    mevBidding: queries[12].data?.fct_mev_bid_highest_value_by_builder_chunked_50ms ?? [],
    committees: queries[13].data?.int_beacon_committee_head ?? [],
    preparedBlocks: queries[14].data?.fct_prepared_block ?? [],
    relayBids: queries[15].data?.fct_mev_bid_count_by_relay ?? [],
    builderBids: queries[16].data?.fct_mev_bid_count_by_builder ?? [],
    proposerEntity: queries[17].data?.fct_block_proposer_entity ?? [],
    votedForBlocks: queries[19].data?.fct_block_head ?? [],
  };

  // Extract raw API data for SlotProgressTimeline (arrays -> first element)
  const rawApiData: SlotDetailRawApiData = {
    blockHead: data.blockHead[0],
    blockProposer: data.blockProposer[0],
    blockMev: data.blockMev[0],
    blockPropagation: data.blockPropagation,
    attestations: data.attestations,
    committees: data.committees,
    mevBidding: data.mevBidding,
    relayBids: data.relayBids,
  };

  return {
    data,
    rawApiData,
    isLoading: false,
    error: null,
  };
}
