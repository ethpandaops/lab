import { useQueries } from '@tanstack/react-query';
import {
  fctEngineNewPayloadBySlotServiceListOptions,
  fctEngineNewPayloadByElClientServiceListOptions,
  fctEngineGetBlobsBySlotServiceListOptions,
  fctEngineGetBlobsByElClientServiceListOptions,
} from '@/api/@tanstack/react-query.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { REFERENCE_NODE_CLASS } from '@/pages/ethereum/clients/constants';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';
import type {
  FctEngineNewPayloadBySlot,
  FctEngineNewPayloadByElClient,
  FctEngineGetBlobsBySlot,
  FctEngineGetBlobsByElClient,
} from '@/api/types.gen';

export interface SlotEngineTimingsData {
  /** newPayload timing data for this slot (one row per status: VALID, INVALID, etc.) */
  newPayloadByStatus: FctEngineNewPayloadBySlot[];
  /** newPayload per-EL-client breakdown for this slot (one row per client per status) */
  newPayloadByClient: FctEngineNewPayloadByElClient[];
  /** getBlobs timing data for this slot (one row per status: SUCCESS, PARTIAL, etc.) */
  getBlobsByStatus: FctEngineGetBlobsBySlot[];
  /** getBlobs per-EL-client breakdown for this slot (one row per client per status) */
  getBlobsByClient: FctEngineGetBlobsByElClient[];
}

export interface UseSlotEngineTimingsOptions {
  /** The slot number to fetch engine timing data for */
  slot: number;
}

export interface UseSlotEngineTimingsResult {
  data: SlotEngineTimingsData | null;
  /** Whether each call's timings are the EIP-7870 reference nodes', rather than general Xatu nodes' */
  referenceNodes: { newPayload: boolean; getBlobs: boolean };
  isLoading: boolean;
  error: Error | null;
}

/**
 * Hook to fetch engine API timing data for a specific slot.
 * Fetches both newPayload and getBlobs timing data along with per-client breakdowns. Reads the EIP-7870 reference
 * nodes, whose hardware is alike, or general Xatu nodes for a call no reference node timed, as on the testnets.
 *
 * @param options - The slot number
 * @returns Object containing engine timing data, loading state, and error state
 */
export function useSlotEngineTimings({ slot }: UseSlotEngineTimingsOptions): UseSlotEngineTimingsResult {
  const { currentNetwork } = useNetwork();

  const queries = useQueries({
    queries: [
      // newPayload timing for this slot
      {
        ...fctEngineNewPayloadBySlotServiceListOptions({
          query: {
            slot_eq: slot,
          },
        }),
        enabled: !!currentNetwork && slot > 0,
        retry: GLAMSTERDAM_RETRY,
      },
      // newPayload per-EL-client for this slot
      {
        ...fctEngineNewPayloadByElClientServiceListOptions({
          query: {
            slot_eq: slot,
          },
        }),
        enabled: !!currentNetwork && slot > 0,
        retry: GLAMSTERDAM_RETRY,
      },
      // getBlobs timing for this slot
      {
        ...fctEngineGetBlobsBySlotServiceListOptions({
          query: {
            slot_eq: slot,
          },
        }),
        enabled: !!currentNetwork && slot > 0,
        retry: GLAMSTERDAM_RETRY,
      },
      // getBlobs per-EL-client for this slot
      {
        ...fctEngineGetBlobsByElClientServiceListOptions({
          query: {
            slot_eq: slot,
          },
        }),
        enabled: !!currentNetwork && slot > 0,
        retry: GLAMSTERDAM_RETRY,
      },
    ],
  });

  const isLoading = queries.some(query => query.isLoading);
  const error = (queries.find(query => query.error)?.error as Error) || null;

  if (isLoading || error) {
    return {
      data: null,
      referenceNodes: { newPayload: false, getBlobs: false },
      isLoading,
      error,
    };
  }

  const all: SlotEngineTimingsData = {
    newPayloadByStatus: queries[0].data?.fct_engine_new_payload_by_slot ?? [],
    newPayloadByClient: queries[1].data?.fct_engine_new_payload_by_el_client ?? [],
    getBlobsByStatus: queries[2].data?.fct_engine_get_blobs_by_slot ?? [],
    getBlobsByClient: queries[3].data?.fct_engine_get_blobs_by_el_client ?? [],
  };
  const isReference = (row: { node_class?: string }): boolean => row.node_class === REFERENCE_NODE_CLASS;
  const newPayload = all.newPayloadByStatus.some(isReference);
  const referenceNodes = {
    newPayload,
    // Without rows of its own, the call follows the nodes newPayload was timed on
    getBlobs: all.getBlobsByStatus.length ? all.getBlobsByStatus.some(isReference) : newPayload,
  };
  const ofNodes = <T extends { node_class?: string }>(rows: T[], reference: boolean): T[] =>
    rows.filter(row => isReference(row) === reference);
  const data: SlotEngineTimingsData = {
    newPayloadByStatus: ofNodes(all.newPayloadByStatus, referenceNodes.newPayload),
    newPayloadByClient: ofNodes(all.newPayloadByClient, referenceNodes.newPayload),
    getBlobsByStatus: ofNodes(all.getBlobsByStatus, referenceNodes.getBlobs),
    getBlobsByClient: ofNodes(all.getBlobsByClient, referenceNodes.getBlobs),
  };

  return {
    data,
    referenceNodes,
    isLoading: false,
    error: null,
  };
}
