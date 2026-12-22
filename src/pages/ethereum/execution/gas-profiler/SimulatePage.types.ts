import { z } from 'zod';
import type { GasSchedule as ForkGasSchedule } from '@/lab-api';
import { SIM_TX_SORT_FIELDS } from './utils/simulationTransactionFilters';

/**
 * Zod schema for simulate page search parameters
 */
export const gasProfilerSimulateSearchSchema = z.object({
  // Block number to simulate
  block: z.coerce.number().optional(),
  // Transactions tab: search, filters, sort and page
  txQ: z.coerce.string().optional(),
  txDiverged: z.boolean().optional().catch(undefined),
  txStatusChanged: z.boolean().optional().catch(undefined),
  txErrors: z.boolean().optional().catch(undefined),
  txStatus: z.enum(['succeeded', 'failed']).optional().catch(undefined),
  txChange: z.enum(['up', 'down', 'none']).optional().catch(undefined),
  txGasMin: z.coerce.number().min(0).optional().catch(undefined),
  txGasMax: z.coerce.number().min(0).optional().catch(undefined),
  txImpactMin: z.coerce.number().min(0).optional().catch(undefined),
  txSort: z.enum(SIM_TX_SORT_FIELDS).optional().catch(undefined),
  txDir: z.enum(['asc', 'desc']).optional().catch(undefined),
  txPage: z.coerce.number().int().min(0).optional().catch(undefined),
  txPageSize: z.coerce.number().int().min(1).max(100).optional().catch(undefined),
});

export type GasProfilerSimulateSearch = z.infer<typeof gasProfilerSimulateSearchSchema>;

/**
 * Gas schedule with all configurable gas parameters
 * Each field is optional - only provided values override defaults
 * Parameters vary by fork - the API only returns valid params for the block's fork
 */
export interface GasSchedule {
  // Storage - SLOAD (pre-Berlin: single SLOAD, post-Berlin: cold/warm)
  SLOAD?: number; // pre-Berlin: 200 (EIP-150)
  SLOAD_COLD?: number; // Berlin+: 2100
  SLOAD_WARM?: number; // Berlin+: 100

  // Storage - SSTORE (Istanbul+: EIP-2200 net metered)
  SSTORE_SET?: number; // Istanbul+: 20000
  SSTORE_RESET?: number; // Istanbul+: 2900

  // Calls - access costs (pre-Berlin: single CALL_BASE, post-Berlin: cold/warm)
  CALL_BASE?: number; // pre-Berlin: varies by fork
  CALL_COLD?: number; // Berlin+: 2600
  CALL_WARM?: number; // Berlin+: 100
  CALL_VALUE_XFER?: number; // all forks: 9000
  CALL_NEW_ACCOUNT?: number; // all forks: 25000

  // Ethereum state access
  BALANCE?: number; // varies by fork (Frontier: 20, EIP-150: 400, EIP-1884: 700)
  EXTCODESIZE?: number; // varies by fork
  EXTCODECOPY?: number; // varies by fork (base cost)
  EXTCODEHASH?: number; // Constantinople+

  // Memory/Hashing
  KECCAK256?: number; // all forks: 30
  KECCAK256_WORD?: number; // all forks: 6
  MEMORY?: number; // all forks: 3
  COPY?: number; // all forks: 3

  // Logs
  LOG?: number; // all forks: 375
  LOG_TOPIC?: number; // all forks: 375
  LOG_DATA?: number; // all forks: 8

  // Creates
  CREATE?: number; // all forks: 32000
  CREATE2?: number; // Constantinople+: 32000

  // Contract termination
  SELFDESTRUCT?: number; // varies by fork

  // Exponentiation
  EXP?: number; // all forks: 10
  EXP_BYTE?: number; // Frontier: 10, EIP-160+: 50

  // Allow any additional parameters the API might return
  [key: string]: number | undefined;
}

/**
 * Gas schedule defaults with descriptions from API
 * Contains both the numeric values and human-readable descriptions for tooltips
 */
export type GasScheduleDefaults = ForkGasSchedule;

/**
 * Glamsterdam (EIP-8007) gas schedule preset, for simulating blocks from before the fork at its prices.
 *
 * Those blocks run under the old rules, so a new account or storage slot has its state gas (EIP-8037, 1,530 per byte)
 * added to the parameter that priced it before the fork.
 */
export const GLAMSTERDAM_PRESET: Record<string, number> = {
  // EIP-2780: transaction base cost
  TX_BASE: 12_000,
  TX_CREATE_BASE: 207_600, // 12,000 + 12,000 to create a contract + 183,600 for its account (EIP-8037)
  TX_CALL: 3_000,
  TX_VALUE: 6_000,

  // EIP-7976: calldata floor
  TX_FLOOR_PER_TOKEN: 16,

  // EIP-8038: account and storage access. Access lists include EIP-7981's 64 gas per byte
  CALL_COLD: 3_000,
  CALL_VALUE_XFER: 11_300, // 9,000 account write + 2,300 stipend
  SSTORE_RESET: 12_200, // 10,000 storage write + 2,100 cold + 100 warm, which the simulator takes off again
  TX_ACCESS_LIST_ADDR: 4_180, // 2,900 + 20 bytes
  TX_ACCESS_LIST_KEY: 4_048, // 2,000 + 32 bytes

  // EIP-8037: state gas
  SSTORE_SET: 108_020, // 97,920 for 64 bytes + 10,000 storage write + 100 warm
  CALL_NEW_ACCOUNT: 183_600, // 120 bytes
  CREATE: 195_600, // 183,600 + 12,000
  CREATE2: 195_600,
  CREATE_DATA: 1_530,
  CREATE_BY_SELFDESTRUCT: 192_600, // 183,600 + 9,000 account write
  TX_AUTH_COST: 64_506, // 7,816 + 9,000 account write + 23 bytes + 12,500 the old rules refund
};

/**
 * Summary of gas usage (original or simulated)
 */
interface BlockGasSummary {
  /** From Glamsterdam, the larger of execution and state gas */
  gasUsed: number;
  /** Only on blocks from Glamsterdam on */
  executionGasUsed?: number;
  /** Only on blocks from Glamsterdam on that used state gas */
  stateGasUsed?: number;
  gasLimit: number;
  wouldExceedLimit: boolean;
}

/**
 * Represents an error that occurred during a nested call in the call tree.
 * Used to show WHERE errors occur, not just that they occurred.
 */
export interface CallError {
  /** Call depth in the call tree (0 = top-level, 1+ = nested) */
  depth: number;
  /** Type of call (CALL, DELEGATECALL, STATICCALL, CREATE, etc.) */
  type: string;
  /** Error message (e.g., "execution reverted", "out of gas") */
  error: string;
  /** Target contract address (truncated to 20 chars) */
  address: string;
}

/**
 * Transaction summary from simulation (lightweight, no trace)
 */
export interface TxSummary {
  hash: string;
  index: number;
  originalStatus: 'success' | 'failed';
  simulatedStatus: 'success' | 'failed';
  originalGas: number;
  simulatedGas: number;
  deltaPercent: number;
  /** True if execution paths diverged (different opcode counts) */
  diverged: boolean;
  /** Number of REVERT opcodes in original execution (includes nested calls) */
  originalReverts: number;
  /** Number of REVERT opcodes in simulated execution (includes nested calls) */
  simulatedReverts: number;
  /** Errors from nested calls in original execution */
  originalErrors: CallError[];
  /** Errors from nested calls in simulated execution */
  simulatedErrors: CallError[];
  /** Pre-execution error (e.g. "intrinsic gas too low") when execution fails before the EVM runs */
  error?: string;
}

/**
 * Opcode-level gas summary
 * Counts and gas are tracked separately for original and simulated
 * because execution paths may diverge with different gas costs.
 */
export interface OpcodeSummary {
  originalCount: number;
  originalGas: number;
  simulatedCount: number;
  simulatedGas: number;
}

/**
 * Block simulation result (summaries only)
 */
export interface BlockSimulationResult {
  blockNumber: number;
  original: BlockGasSummary;
  simulated: BlockGasSummary;
  transactions: TxSummary[];
  opcodeBreakdown: Record<string, OpcodeSummary>;
}
