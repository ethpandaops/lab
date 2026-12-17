import { z } from 'zod';

/** The chains the bridge tables cover, in the order the tabs list them, keyed by their `chain` value in xatu-cbt */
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

/** Change types in the order a sentence lists them, with their chip label */
export const CHANGE_TYPES = {
  upgrade: 'Upgrade',
  custody: 'Custody',
  pause: 'Pause',
  unpause: 'Unpause',
  owner: 'Owner',
  admin: 'Admin',
  permission: 'Permission',
  verifier: 'Verifier',
  game_type: 'Game type',
  dvn_config: 'DVN config',
  config: 'Config',
  initialize: 'Initialize',
  app_settings: 'LayerZero app settings',
} as const;

export type ChangeType = keyof typeof CHANGE_TYPES;

/** The tabs of the Bridges page, in the order they show; the first opens by default */
export const BRIDGE_TABS = ['overview', 'withdrawals', 'proofs', 'changes'] as const;

/**
 * Search params of the Bridges page: the tab, the chain filter that every tab shares (unset for every chain), and the
 * kind of change the Changes tab lists (unset for every kind)
 */
export const bridgesSearchSchema = z.object({
  tab: z.enum(BRIDGE_TABS).default('overview').catch('overview'),
  chain: z
    .enum(BRIDGE_CHAIN_IDS as [BridgeChain, ...BridgeChain[]])
    .optional()
    .catch(undefined),
  type: z
    .enum(Object.keys(CHANGE_TYPES) as [ChangeType, ...ChangeType[]])
    .optional()
    .catch(undefined),
});

export const DAY_SECONDS = 86_400;

/** Days the summaries, tables and lists cover */
export const SUMMARY_DAYS = 30;

/** Days the ETH held chart and the change timeline cover */
export const HISTORY_DAYS = 90;

/** The tables each part of the Bridges page reads */
export const BRIDGE_TABLES = {
  escrow: 'fct_bridge_escrow_balance_daily',
  layerzero: 'fct_layerzero_packet_daily',
  withdrawals: 'fct_bridge_withdrawal_daily',
  proofs: 'fct_bridge_proof_daily',
  changes: 'fct_bridge_contract_change',
  opWithdrawals: 'fct_op_withdrawal',
  disputeGames: 'fct_op_dispute_game',
  assertions: 'fct_arbitrum_assertion',
} as const;

/**
 * The incremental tables each daily rollup is built from. A rollup writes a row for every chain and day through today,
 * so its recent days are whole only while every source has reached the head.
 */
export const ROLLUP_SOURCES = {
  withdrawals: ['int_op_portal_event', 'fct_arbitrum_withdrawal', 'int_lighter_withdrawal'],
  proofs: ['int_lighter_batch'],
} as const;

/**
 * The table whose bounds entry says each part of the Bridges page has data. The bounds list incremental tables only,
 * so a scheduled table is checked through an incremental one it reads; all are bridge models that run on mainnet only.
 * Lighter's batches in the proof rollup come from int_lighter_batch.
 */
export const BRIDGE_GATES: Record<keyof typeof BRIDGE_TABLES, string> = {
  escrow: 'fct_bridge_escrow_balance_daily',
  layerzero: 'fct_layerzero_packet_daily',
  withdrawals: 'int_op_portal_event',
  proofs: 'int_lighter_batch',
  changes: 'int_bridge_contract_change',
  opWithdrawals: 'int_op_portal_event',
  disputeGames: 'int_op_dispute_game',
  assertions: 'int_arbitrum_rollup_event',
};
