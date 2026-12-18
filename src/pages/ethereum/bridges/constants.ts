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

/**
 * Each chain's official logo mark from its brand kit (sources in public/images/external/chains/README.md), with a
 * variant for dark themes where the mark would vanish on them, and the smallest size its brand guidelines allow
 */
const LOGOS = '/images/external/chains';

export const CHAIN_LOGOS: Record<BridgeChain, { light: string; dark?: string; minSize?: number }> = {
  base: { light: `${LOGOS}/base.svg` },
  arbitrum_one: { light: `${LOGOS}/arbitrum_one.svg` },
  op_mainnet: { light: `${LOGOS}/op_mainnet.svg` },
  unichain: { light: `${LOGOS}/unichain.svg` },
  robinhood_chain: { light: `${LOGOS}/robinhood_chain.jpg`, minSize: 20 },
  lighter: { light: `${LOGOS}/lighter.svg`, dark: `${LOGOS}/lighter-dark.svg` },
  layerzero: { light: `${LOGOS}/layerzero.svg`, dark: `${LOGOS}/layerzero-dark.svg` },
};

/**
 * The groups the Changes tab sorts contract changes into, most consequential first, with their chip label. LayerZero
 * apps' own settings are a group apart, shown only when picked.
 */
export const CHANGE_GROUPS = {
  pauses: 'Pauses',
  upgrades: 'Upgrades',
  control: 'Control',
  proof: 'Proof system',
  setup: 'Config',
  apps: 'LayerZero app settings',
} as const;

export type ChangeGroup = keyof typeof CHANGE_GROUPS;

/** The groups in the order a reader looks for them, as the chips and summaries list them */
export const CHANGE_GROUP_ORDER: ChangeGroup[] = ['upgrades', 'control', 'pauses', 'proof', 'setup', 'apps'];

/** The tabs of the Bridges page, in the order they show; the first opens by default */
export const BRIDGE_TABS = ['overview', 'withdrawals', 'proofs', 'changes'] as const;

/**
 * Search params of the Bridges page: the tab, the comma-separated chains every tab shows, such as "base,unichain"
 * (unset for every chain), and the comma-separated change groups the Changes tab lists, such as "upgrades,control"
 * (unset for every protocol change)
 */
export const bridgesSearchSchema = z.object({
  tab: z.enum(BRIDGE_TABS).default('overview').catch('overview'),
  chain: z.string().optional().catch(undefined),
  kinds: z.string().optional().catch(undefined),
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
