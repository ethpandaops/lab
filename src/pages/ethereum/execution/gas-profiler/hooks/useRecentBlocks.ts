import { useQuery, keepPreviousData } from '@tanstack/react-query';
import {
  intBlockCanonicalServiceList,
  intBlockOpcodeGasServiceList,
  intTransactionCallFrameServiceList,
} from '@/api/sdk.gen';
import type { IntTransactionCallFrame } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { useGasProfilerBounds } from './useGasProfilerBounds';

/**
 * Lightweight block summary for Recent Blocks visualization
 */
interface BlockSummary {
  blockNumber: number;
  /** Receipt gas used by the block, or null when the block header isn't available */
  gasUsed: number | null;
  /** Block gas limit, or null when the block header isn't available */
  gasLimit: number | null;
  /** Opcodes the block ran, or null when its trace is missing */
  opcodeCount: number | null;
}

const NO_BLOCKS: BlockSummary[] = [];

export interface UseRecentBlocksOptions {
  /** Number of recent blocks to fetch (default: 6) */
  count?: number;
  /** Offset from the anchor block (0 = at anchor, 6 = 6 blocks back, etc.) */
  offset?: number;
  /** Pin view to this block number instead of always chasing bounds.max */
  anchorBlock?: number;
}

export interface UseRecentBlocksResult {
  blocks: BlockSummary[];
  /** True only on initial load (no data yet) */
  isLoading: boolean;
  /** True when fetching new data (including background refetch) */
  isFetching: boolean;
  error: Error | null;
  /** Whether there are older blocks available to load */
  hasOlderBlocks: boolean;
  /** Whether there are newer blocks beyond the current view */
  hasNewerBlocks: boolean;
  /** Whether the view includes the actual latest indexed block */
  isAtLatest: boolean;
  /** Number of new blocks available beyond the current view */
  newerBlockCount: number;
  /** The bounds of available data */
  bounds: { min: number; max: number } | undefined;
}

/**
 * Whether a block without opcode rows is known to have run none, as a block of plain transfers does. Its frames look the
 * same when its trace is missing, except that only a traced transaction has a refund, 0 included.
 */
function ranNoOpcodes(frames: IntTransactionCallFrame[]): boolean {
  return (
    frames.length > 0 &&
    frames.every(f => !f.opcode_count && (f.call_frame_id !== 0 || typeof f.gas_refund === 'number'))
  );
}

/**
 * Hook to fetch lightweight summary data for recent blocks.
 * Gas used and gas limit come from the block header (int_block_canonical);
 * opcode counts come from int_block_opcode_gas, which has no rows for a block that ran no opcodes.
 *
 * When `anchorBlock` is provided, the view is pinned to that block
 * instead of always following bounds.max. This prevents the view
 * from jumping when new blocks are indexed.
 */
export function useRecentBlocks({
  count = 6,
  offset = 0,
  anchorBlock,
}: UseRecentBlocksOptions = {}): UseRecentBlocksResult {
  const { currentNetwork } = useNetwork();

  // Get bounds (intersection of all gas profiler tables)
  const { data: bounds, isLoading: boundsLoading } = useGasProfilerBounds();

  // Use anchor block if provided, otherwise fall back to bounds.max
  const effectiveMax = anchorBlock ?? bounds?.max ?? null;
  const maxBlock = effectiveMax ? effectiveMax - offset : null;
  const minBlock = maxBlock ? Math.max(bounds?.min ?? 0, maxBlock - count + 1) : null;

  // The table is keyed by slot time. Each post-merge block takes at least one 12s slot, so a block
  // can't be older than this lower bound, which keeps the scan small.
  const mergeAnchor = currentNetwork?.forks?.execution?.paris;
  const minSlotTime =
    minBlock === null || !currentNetwork
      ? null
      : mergeAnchor
        ? mergeAnchor.timestamp + 12 * Math.max(0, minBlock - mergeAnchor.block)
        : currentNetwork.genesis_time;

  const {
    data: blocks = NO_BLOCKS,
    isLoading: dataLoading,
    isFetching,
    error,
  } = useQuery({
    queryKey: ['gas-profiler', 'recent-blocks', minBlock, maxBlock, minSlotTime],
    queryFn: async ({ signal }): Promise<BlockSummary[]> => {
      const [opcodes, headers] = await Promise.all([
        intBlockOpcodeGasServiceList({
          query: {
            block_number_gte: minBlock!,
            block_number_lte: maxBlock!,
            page_size: 10000, // Get all opcodes for these blocks
          },
          signal,
        }),
        intBlockCanonicalServiceList({
          query: {
            slot_start_date_time_gte: minSlotTime!,
            execution_payload_block_number_gte: minBlock!,
            execution_payload_block_number_lte: maxBlock!,
            page_size: 100,
          },
          signal,
        }),
      ]);

      const summaries = new Map<number, BlockSummary>();
      for (const row of headers.data?.int_block_canonical ?? []) {
        const blockNumber = row.execution_payload_block_number;
        if (blockNumber === undefined) continue;
        const gasUsed = row.execution_payload_gas_used ?? null;
        summaries.set(blockNumber, {
          blockNumber,
          gasUsed,
          gasLimit: row.execution_payload_gas_limit ?? null,
          opcodeCount: gasUsed === 0 ? 0 : null,
        });
      }
      for (const row of opcodes.data?.int_block_opcode_gas ?? []) {
        const blockNumber = row.block_number;
        if (blockNumber === undefined) continue;
        const summary = summaries.get(blockNumber) ?? { blockNumber, gasUsed: null, gasLimit: null, opcodeCount: null };
        summaries.set(blockNumber, { ...summary, opcodeCount: (summary.opcodeCount ?? 0) + (row.count ?? 0) });
      }

      const withoutOpcodes = [...summaries.values()].filter(s => s.opcodeCount === null);
      if (withoutOpcodes.length) {
        const frames = await fetchAllPages<IntTransactionCallFrame>(
          intTransactionCallFrameServiceList,
          { query: { block_number_in_values: withoutOpcodes.map(s => s.blockNumber).join(','), page_size: 10000 } },
          'int_transaction_call_frame',
          signal
        );
        for (const summary of withoutOpcodes) {
          if (ranNoOpcodes(frames.filter(f => f.block_number === summary.blockNumber))) summary.opcodeCount = 0;
        }
      }

      return [...summaries.values()].sort((a, b) => a.blockNumber - b.blockNumber);
    },
    enabled: minBlock !== null && maxBlock !== null && minSlotTime !== null,
    staleTime: 30_000, // 30 seconds
    placeholderData: keepPreviousData, // Keep showing previous data while new data loads
  });

  // Calculate navigation availability
  const hasOlderBlocks = bounds?.min !== undefined && minBlock !== null && minBlock > bounds.min;
  const viewMax = maxBlock ?? 0;
  const hasNewerBlocks = bounds?.max !== undefined && viewMax > 0 && viewMax < bounds.max;
  const newerBlockCount = bounds?.max !== undefined && viewMax > 0 ? Math.max(0, bounds.max - viewMax) : 0;
  const isAtLatest = !hasNewerBlocks;

  return {
    blocks,
    isLoading: boundsLoading || dataLoading,
    isFetching,
    error: error as Error | null,
    hasOlderBlocks,
    hasNewerBlocks,
    isAtLatest,
    newerBlockCount,
    bounds,
  };
}
