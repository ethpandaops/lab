import { z } from 'zod';

/** The only network the staking and restaking models run on; the start blocks below are its blocks */
export const STAKING_NETWORK = 'mainnet';

/** A liquid staking protocol in the generic staking tables, keyed by its `protocol` value */
export interface StakingProtocol {
  /** The `protocol` value and the route slug */
  id: 'lido' | 'etherfi' | 'cbeth' | 'rocketpool';
  name: string;
  /** Token symbol as written, e.g. stETH */
  token: string;
  /** Token the exchange rate prices: the wrapped token for rebasing ones, e.g. wstETH */
  rateToken: string;
  /** What the rate prices it in: the rebasing token it unwraps to, or ETH */
  rateBase: string;
  /** Organisation whose entity page has the protocol's validators and stake, and its name */
  entity: string;
  entityName: string;
  /** Short cell text and the reason the protocol has no onchain withdrawal queue; undefined when it has one */
  noQueue?: { label: string; reason: string };
  /** Why the protocol has no onchain deposits and payouts; undefined when it has them */
  noFlows?: string;
  /** What its ETH paid out counts, as a sentence */
  paidOut?: string;
  /** Incremental tables the protocol's rates are built from, each with the block its history must reach */
  rateSources: Array<[table: string, startBlock: number]>;
  /** Incremental tables its flows and queue are built from */
  flowSources: Array<[table: string, startBlock: number]>;
  /** UTC day of its first rate update: a rebuild from its whole history has a rate row from then */
  firstRateDay: string;
  /** UTC day of its first deposit or withdrawal; undefined without onchain flows */
  firstFlowDay?: string;
}

export const STAKING_PROTOCOLS: StakingProtocol[] = [
  {
    id: 'lido',
    name: 'Lido',
    token: 'stETH',
    rateToken: 'wstETH',
    rateBase: 'stETH',
    entity: 'lido',
    entityName: 'Lido',
    paidOut: 'Paid out is withdrawal claims.',
    rateSources: [['fct_lido_oracle_report', 17_260_000]],
    flowSources: [
      ['int_lido_deposit', 11_480_000],
      ['int_lido_withdrawal_queue_event', 17_260_000],
    ],
    firstRateDay: '2023-05-16',
    firstFlowDay: '2020-12-18',
  },
  {
    id: 'etherfi',
    name: 'ether.fi',
    token: 'eETH',
    rateToken: 'weETH',
    rateBase: 'eETH',
    entity: 'etherfi',
    entityName: 'ether.fi',
    paidOut: 'Paid out is withdrawal claims and instant redemptions.',
    rateSources: [['int_etherfi_exchange_rate', 17_100_000]],
    flowSources: [
      ['int_etherfi_deposit', 17_100_000],
      ['int_etherfi_withdrawal_event', 17_100_000],
      ['int_etherfi_liquifier_deposit', 17_100_000],
    ],
    firstRateDay: '2023-11-11',
    firstFlowDay: '2023-07-10',
  },
  {
    id: 'cbeth',
    name: 'cbETH',
    token: 'cbETH',
    rateToken: 'cbETH',
    rateBase: 'ETH',
    entity: 'coinbase',
    entityName: 'Coinbase',
    noQueue: { label: 'Not onchain', reason: 'Holders redeem cbETH through Coinbase, so there is no onchain queue.' },
    noFlows: 'ETH goes in and out through Coinbase, so there are no onchain deposits or payouts.',
    rateSources: [['int_cbeth_exchange_rate', 14_100_000]],
    flowSources: [],
    firstRateDay: '2022-02-04',
  },
  {
    id: 'rocketpool',
    name: 'Rocket Pool',
    token: 'rETH',
    rateToken: 'rETH',
    rateBase: 'ETH',
    entity: 'rocket-pool',
    entityName: 'Rocket Pool',
    noQueue: {
      label: 'No queue',
      reason: 'Holders burn rETH for ETH from Rocket Pool directly, so there is no queue.',
    },
    paidOut: 'Paid out is rETH burned for ETH.',
    rateSources: [['int_rocketpool_network_balance', 13_330_000]],
    flowSources: [['int_rocketpool_reth_event', 13_330_000]],
    firstRateDay: '2021-10-02',
    firstFlowDay: '2021-10-02',
  },
];

/** The liquid staking protocol an organisation runs, when lab has a page for it */
export const stakingProtocolOf = (organisation: string): StakingProtocol | undefined =>
  STAKING_PROTOCOLS.find(p => p.entity === organisation);

/** Tries before a staking query shows its error, so a table cbt-api doesn't serve fails instead of loading forever */
export const QUERY_RETRIES = 3;

/** Range the charts cover; `all` reaches back to each protocol's first day */
export type StakingRange = '30d' | '90d' | '1y' | 'all';

export const DEFAULT_STAKING_RANGE: StakingRange = '90d';

export const STAKING_RANGE_DAYS: Record<StakingRange, number | null> = {
  '30d': 30,
  '90d': 90,
  '1y': 365,
  all: null,
};

export const STAKING_RANGE_OPTIONS = [
  { value: '30d', label: '30d' },
  { value: '90d', label: '90d' },
  { value: '1y', label: '1y' },
  { value: 'all', label: 'All' },
] as const;

/** The page's tabs in order, by their `?tab=` id */
export const STAKING_TABS = ['overview', 'lido', 'etherfi', 'cbeth', 'rocketpool', 'restaking'] as const;

export const stakingSearchSchema = z.object({
  tab: z.enum(STAKING_TABS).default('overview').catch('overview'),
  t: z.enum(['30d', '90d', '1y', 'all']).optional().catch(undefined),
});

/** Days the overview's net flow column covers, whatever the charts' range */
export const NET_FLOW_DAYS = 30;

/** Block the EigenLayer models backfill from; restaking totals are complete once every source reaches it */
export const EIGENLAYER_START_BLOCK = 17_445_000;

/** UTC day the first EigenPod was deployed: a rebuild from the whole history counts pods from then */
export const EIGENLAYER_FIRST_DAY = '2023-06-13';

export const EIGENLAYER_SOURCES = [
  'int_eigenlayer_pod',
  'int_eigenlayer_pod_event',
  'int_eigenlayer_staker_event',
  'int_eigenlayer_operator_event',
  'int_eigenlayer_slashing_event',
];

/** UTC day of Lido's first exit request */
export const LIDO_FIRST_EXIT_DAY = '2023-06-04';

/** Lido's exit requests and operator names; exits come from `fct_validator_event`, which must reach genesis */
export const LIDO_EXIT_SOURCES: Array<[table: string, startBlock: number]> = [
  ['int_lido_exit_request', 17_400_000],
  ['int_lido_node_operator_event', 11_480_000],
];
