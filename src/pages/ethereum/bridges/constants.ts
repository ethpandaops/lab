import { z } from 'zod';

/** The chains the bridge tables cover, in the order the pages list them, keyed by their `chain` value in xatu-cbt */
export const BRIDGE_CHAINS = {
  base: 'Base',
  arbitrum_one: 'Arbitrum One',
  op_mainnet: 'OP Mainnet',
  unichain: 'Unichain',
  robinhood_chain: 'Robinhood Chain',
  lighter: 'Lighter',
  layerzero: 'LayerZero',
} as const;

export type BridgeChain = keyof typeof BRIDGE_CHAINS;

export const BRIDGE_CHAIN_IDS = Object.keys(BRIDGE_CHAINS) as BridgeChain[];

/** Search params shared by every Bridges page: the chain filter, unset for every chain */
export const bridgesSearchSchema = z.object({
  chain: z
    .enum(BRIDGE_CHAIN_IDS as [BridgeChain, ...BridgeChain[]])
    .optional()
    .catch(undefined),
});

export const DAY_SECONDS = 86_400;

/** Days the summaries, tables and lists cover */
export const SUMMARY_DAYS = 30;

/** Days the ETH held chart covers */
export const HISTORY_DAYS = 90;

/**
 * Days of proofs read to time the withdrawals finalized over the summary window, so a withdrawal that took longer
 * than the window to finalize still counts
 */
export const PROOF_LOOKBACK_DAYS = 60;

/** The tables each part of the Bridges pages reads */
export const BRIDGE_TABLES = {
  escrow: 'fct_bridge_escrow_balance_daily',
  layerzero: 'fct_layerzero_packet_daily',
  opWithdrawals: 'fct_op_withdrawal',
  disputeGames: 'fct_op_dispute_game',
  assertions: 'fct_arbitrum_assertion',
} as const;

/**
 * The table whose bounds entry says each part of the Bridges pages has data. The bounds list incremental tables only,
 * so a scheduled table is checked through an incremental one it reads; all are bridge models that run on mainnet only.
 */
export const BRIDGE_GATES: Record<keyof typeof BRIDGE_TABLES, string> = {
  escrow: 'fct_bridge_escrow_balance_daily',
  layerzero: 'fct_layerzero_packet_daily',
  opWithdrawals: 'int_op_portal_event',
  disputeGames: 'int_op_dispute_game',
  assertions: 'int_arbitrum_rollup_event',
};
