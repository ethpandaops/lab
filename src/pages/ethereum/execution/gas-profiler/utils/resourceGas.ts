/**
 * Resource gas types, constants, and helpers.
 *
 * Resource categories decompose EVM gas into the system resources it pays for:
 * Compute, Memory, Address Access, State Growth, History, Bloom Topics, Block Size.
 *
 * This is a different dimension from opcode categories which answer
 * "which EVM instructions used gas?" -- resource categories answer
 * "what system resources did gas pay for?"
 */

import type {
  IntBlockResourceGas,
  IntTransactionCallFrame,
  IntTransactionResourceGas,
  IntTransactionCallFrameOpcodeResourceGas,
} from '@/api/types.gen';
import { getDataVizColors } from '@/utils/dataVizColors';
import { isPrecompileAddress } from './precompileNames';

const { DATA_COLORS } = getDataVizColors();

/** Canonical resource category names */
type ResourceCategory =
  | 'Compute'
  | 'Memory'
  | 'Address Access'
  | 'State Growth'
  | 'History'
  | 'Bloom Topics'
  | 'Block Size';

/** Color scheme deliberately distinct from opcode CATEGORY_COLORS */
export const RESOURCE_COLORS: Record<ResourceCategory | 'Refund', string> & Record<string, string> = {
  Compute: DATA_COLORS.blue,
  Memory: DATA_COLORS.violet,
  'Address Access': DATA_COLORS.amber,
  'State Growth': DATA_COLORS.red,
  History: DATA_COLORS.cyan,
  'Bloom Topics': DATA_COLORS.pink,
  'Block Size': DATA_COLORS.slate,
  Refund: DATA_COLORS.green,
};

/** A single resource breakdown entry for display */
export interface ResourceGasEntry {
  category: string;
  gas: number;
  percentage: number;
  color: string;
}

/**
 * Extract resource gas fields from a block or transaction resource gas record
 * into a sorted array of entries suitable for chart display.
 */
export function toResourceEntries(
  record: IntBlockResourceGas | IntTransactionResourceGas | null | undefined
): ResourceGasEntry[] {
  if (!record) return [];

  const raw: [string, number][] = [
    ['Compute', record.gas_compute ?? 0],
    ['Memory', record.gas_memory ?? 0],
    ['Address Access', record.gas_address_access ?? 0],
    ['State Growth', record.gas_state_growth ?? 0],
    ['History', record.gas_history ?? 0],
    ['Bloom Topics', record.gas_bloom_topics ?? 0],
    ['Block Size', record.gas_block_size ?? 0],
  ];

  const total = raw.reduce((sum, [, v]) => sum + v, 0);
  if (total === 0) return [];

  return raw
    .filter(([, v]) => v > 0)
    .map(([category, gas]) => ({
      category,
      gas,
      percentage: (gas / total) * 100,
      color: RESOURCE_COLORS[category] ?? DATA_COLORS.slate,
    }))
    .sort((a, b) => b.gas - a.gas);
}

/**
 * Aggregate per-opcode resource gas records into category totals.
 * Used for transaction-level and call-frame-level resource breakdowns.
 *
 * `frames` are the call frames the records belong to. Their gas outside opcodes is added the way the CBT models split
 * it, so the entries add up to the frames' gas: a precompile is Compute, and what the transaction pays outside its
 * calls is State Growth, except for writing accounts and loading delegated code (Address Access) and for hashing a
 * new contract's code or running a precompile it calls directly (Compute).
 */
export function aggregateOpcodeResourceGas(
  records: IntTransactionCallFrameOpcodeResourceGas[],
  frames: IntTransactionCallFrame[] = []
): ResourceGasEntry[] {
  const totals: Record<string, number> = {};
  const add = (category: ResourceCategory, gas: number | undefined): void => {
    totals[category] = (totals[category] ?? 0) + (gas ?? 0);
  };

  for (const r of records) {
    add('Compute', r.gas_compute);
    add('Memory', r.gas_memory);
    add('Address Access', r.gas_address_access);
    add('State Growth', r.gas_state_growth);
    add('History', r.gas_history);
    add('Bloom Topics', r.gas_bloom_topics);
    add('Block Size', r.gas_block_size);
  }

  for (const frame of frames) {
    if (frame.call_frame_id !== 0) {
      if (frame.opcode_count === 0) add('Compute', frame.gas);
      continue;
    }

    const own = records.filter(r => r.call_frame_id === 0);
    const outside = Math.max(0, (frame.gas ?? 0) - own.reduce((sum, r) => sum + (r.gas ?? 0), 0));
    // Without state gas, as before Glamsterdam, only a new contract's code deposit is State Growth
    const stateGas = frame.state_gas ?? (frame.call_type === 'CREATE' ? Infinity : 0);
    const outsideState = Math.max(0, stateGas - own.reduce((sum, r) => sum + (r.gas_state_growth ?? 0), 0));
    const stateGrowth = Math.min(outside, outsideState);
    const isCompute = frame.call_type === 'CREATE' || isPrecompileAddress(frame.target_address);

    add('State Growth', stateGrowth);
    add(isCompute ? 'Compute' : 'Address Access', outside - stateGrowth);
  }

  const total = Object.values(totals).reduce((sum, v) => sum + v, 0);
  if (total === 0) return [];

  return Object.entries(totals)
    .filter(([, v]) => v > 0)
    .map(([category, gas]) => ({
      category,
      gas,
      percentage: (gas / total) * 100,
      color: RESOURCE_COLORS[category] ?? DATA_COLORS.slate,
    }))
    .sort((a, b) => b.gas - a.gas);
}

/** Per-opcode resource attribution row */
export interface OpcodeResourceRow {
  opcode: string;
  totalGas: number;
  count: number;
  compute: number;
  memory: number;
  addressAccess: number;
  stateGrowth: number;
  history: number;
  bloomTopics: number;
  blockSize: number;
}

/**
 * Transform per-opcode resource gas records into rows for the resource table.
 * Aggregates records sharing the same opcode name (across call frames / transactions).
 */
export function toOpcodeResourceRows(records: IntTransactionCallFrameOpcodeResourceGas[]): OpcodeResourceRow[] {
  const map = new Map<string, OpcodeResourceRow>();

  for (const r of records) {
    const opcode = r.opcode ?? 'UNKNOWN';
    const existing = map.get(opcode);
    if (existing) {
      existing.totalGas += r.gas ?? 0;
      existing.count += r.count ?? 0;
      existing.compute += r.gas_compute ?? 0;
      existing.memory += r.gas_memory ?? 0;
      existing.addressAccess += r.gas_address_access ?? 0;
      existing.stateGrowth += r.gas_state_growth ?? 0;
      existing.history += r.gas_history ?? 0;
      existing.bloomTopics += r.gas_bloom_topics ?? 0;
      existing.blockSize += r.gas_block_size ?? 0;
    } else {
      map.set(opcode, {
        opcode,
        totalGas: r.gas ?? 0,
        count: r.count ?? 0,
        compute: r.gas_compute ?? 0,
        memory: r.gas_memory ?? 0,
        addressAccess: r.gas_address_access ?? 0,
        stateGrowth: r.gas_state_growth ?? 0,
        history: r.gas_history ?? 0,
        bloomTopics: r.gas_bloom_topics ?? 0,
        blockSize: r.gas_block_size ?? 0,
      });
    }
  }

  return [...map.values()].sort((a, b) => b.totalGas - a.totalGas);
}

/** Get the refund value from a resource gas record (block or transaction level) */
export function getResourceRefund(record: IntBlockResourceGas | IntTransactionResourceGas | null | undefined): number {
  return record?.gas_refund ?? 0;
}

/** Get total resource gas (sum of all 7 categories, excluding refund) */
export function getTotalResourceGas(
  record: IntBlockResourceGas | IntTransactionResourceGas | null | undefined
): number {
  if (!record) return 0;
  return (
    (record.gas_compute ?? 0) +
    (record.gas_memory ?? 0) +
    (record.gas_address_access ?? 0) +
    (record.gas_state_growth ?? 0) +
    (record.gas_history ?? 0) +
    (record.gas_bloom_topics ?? 0) +
    (record.gas_block_size ?? 0)
  );
}
