import { z } from 'zod';

import { SPEC, specEth, SPECS_COMMIT } from '@/utils/consensus-spec';

/** PQ-Orbit in the Izar spec, at the commit this page follows */
export const SPEC_URL = `https://github.com/ethereum/consensus-specs/blob/${SPECS_COMMIT}/specs/izar/beacon-chain.md#new-compute_core_indices_and_update_churn`;
/** Mainnet's CORE_SIZE */
export const CORE_SIZE_URL = `https://github.com/ethereum/consensus-specs/blob/${SPECS_COMMIT}/configs/mainnet.yaml#L160`;
export const MAGICIANS_POST_URL = 'https://ethereum-magicians.org/t/the-fastest-path-to-pqai-consensus-pq-orbit/30718';
/** The Izar spec, merged Dec 16 '26, which pencils in an 8,192 ETH max effective balance (EIP-8561) */
export const IZAR_SPEC_URL = 'https://github.com/ethereum/consensus-specs/pull/6014';
export const EF_PLAN_URL = 'https://pq.ethereum.org/plan/';
const PQCL_10_URL = 'https://forkcast.org/calls/pqcl/010/';

/** Validators in the core, the only votes finality and fork choice count: the 7,168 in the specs' mainnet config and the sizes under discussion */
export const CORE_SIZES = [6144, 7168, 8192] as const;
export type CoreSize = (typeof CORE_SIZES)[number];
export const DEFAULT_CORE_SIZE: CoreSize = SPEC.CORE_SIZE;

/** Today's max effective balance, which ranks the core */
export const MAX_EFFECTIVE_BALANCE_ETH = specEth(SPEC.MAX_EFFECTIVE_BALANCE_ELECTRA);

/**
 * Balance the calculator gives validators outside the withdrawal-address table: 0x00 validators, which hold at most
 * 32 ETH, and addresses under 64 ETH
 */
export const OUTSIDE_TABLE_ETH = 32;

/**
 * Shares of the core's stake and what holding them lets a holder do. Justification needs two thirds of the core's
 * stake, so more than a third can withhold it; fork choice follows the heavier half.
 */
export const THRESHOLDS = [
  {
    id: 'third',
    label: '⅓',
    share: 1 / 3,
    inclusive: false,
    power: 'Stop finality',
  },
  {
    id: 'half',
    label: '½',
    share: 1 / 2,
    inclusive: false,
    power: 'Pick the head',
  },
  {
    id: 'two-thirds',
    label: '⅔',
    share: 2 / 3,
    inclusive: true,
    power: 'Finalize alone',
  },
] as const;
export type Threshold = (typeof THRESHOLDS)[number];

/** A threshold as the page names it everywhere: "Stop finality (⅓)" */
export const thresholdTitle = (t: Threshold): string => `${t.power} (${t.label})`;

/** The roles attribution names for each validator */
export type Role = 'organisation' | 'allocator' | 'operator_organisation' | 'operator' | 'principal' | 'custodian';

/**
 * Roles the core can be counted by, each with the question it answers: who the stake is with, who can replace the
 * operators, and who runs the keys that sign the votes, who could stall or reorg the chain on their own
 */
export const COUNT_ROLES = [
  { id: 'organisation', label: 'Organisation', question: 'Who the stake is with' },
  { id: 'operator_organisation', label: 'Operator organisation', question: 'Who runs the keys that vote' },
] as const satisfies ReadonlyArray<{ id: Role; label: string; question: string }>;
export type CountRole = (typeof COUNT_ROLES)[number]['id'];
export const DEFAULT_COUNT_ROLE: CountRole = 'organisation';

/** The role a holder splits into: an organisation into the companies running its keys, or a company into whose stake it runs */
export const splitRoleOf = (by: CountRole): CountRole =>
  by === 'operator_organisation' ? 'organisation' : 'operator_organisation';

/** How the core's holders are counted: by one role, with chosen holders split by a second */
export interface HolderView {
  by: Role;
  /** Holders, as counted by `by`, whose validators count under `splitBy` instead */
  split: readonly string[];
  splitBy: Role;
}

/** A view the page's controls can pick */
export interface CountView extends HolderView {
  by: CountRole;
  splitBy: CountRole;
}

/** Hues holders are drawn in, slate left for the rest and red left for the Passes badges */
export const ENTITY_HUES = [
  'blue',
  'orange',
  'emerald',
  'violet',
  'yellow',
  'cyan',
  'pink',
  'lime',
  'indigo',
  'teal',
  'amber',
  'sky',
  'purple',
  'fuchsia',
  'green',
] as const;

/** Range the Today tab's change chart and change column cover; `all` starts at Electra */
export type OrbitRange = '30d' | '90d' | '1y' | 'all';
export const ORBIT_RANGE_DAYS: Record<OrbitRange, number | null> = { '30d': 30, '90d': 90, '1y': 365, all: null };
export const ORBIT_RANGE_OPTIONS = [
  { value: '30d', label: '30d' },
  { value: '90d', label: '90d' },
  { value: '1y', label: '1y' },
  { value: 'all', label: 'Since Electra' },
] as const;
export const DEFAULT_ORBIT_RANGE: OrbitRange = '30d';

/** Window a projection's pace is measured over */
export type PaceWindow = '30d' | '90d' | '1y';
export const PACE_DAYS: Record<PaceWindow, number> = { '30d': 30, '90d': 90, '1y': 365 };
export const PACE_OPTIONS = [
  { value: '30d', label: '30d' },
  { value: '90d', label: '90d' },
  { value: '1y', label: '1y' },
] as const;
export const DEFAULT_PACE: PaceWindow = '30d';

/** Who merges their validators at the fork */
export type MergeMode = 'none' | 'chosen' | 'all';

/** The page's tabs, with ids and anchors of earlier tabs that still open them */
export const ORBIT_TABS = [
  {
    id: 'today',
    label: 'Today',
    aliases: ['history'],
    anchors: ['core-holders', 'entities-needed', 'core-share-history', 'revert-cost-history'],
  },
  { id: 'proposals', label: 'Proposals', aliases: ['what-if', 'pace', 'forked-today'], anchors: ['pace-projection'] },
] as const;

/**
 * Fork dates the Proposals tab offers besides today and a picked one, each with where it comes from. The EF plan names
 * months, so its dates are the month's last day.
 */
export const FORK_DATES = [
  { day: '2027-04-30', short: "End of Apr '27", label: 'Izar, if PQ-Orbit', source: 'EF plan', href: EF_PLAN_URL },
  {
    day: '2027-05-15',
    short: "May 15 '27",
    label: "Developers' estimate",
    source: 'PQ-CL breakout #10',
    href: PQCL_10_URL,
  },
  {
    day: '2027-08-31',
    short: "End of Aug '27",
    label: 'Izar, if PQ-Gasper, after leanVM',
    source: 'EF plan',
    href: EF_PLAN_URL,
  },
] as const;

/** The last fork date the Proposals tab offers, as far as the page projects */
export const PROJECTION_END = FORK_DATES.reduce<string>((last, d) => (d.day > last ? d.day : last), '');

export const orbitSearchSchema = z.object({
  tab: z
    .enum(ORBIT_TABS.flatMap(t => [t.id, ...t.aliases]))
    .optional()
    .catch(undefined),
  by: z
    .enum(COUNT_ROLES.map(r => r.id))
    .optional()
    .catch(undefined),
  split: z.array(z.string()).optional().catch(undefined),
  t: z.enum(['30d', '90d', '1y', 'all']).optional().catch(undefined),
  pace: z.enum(['30d', '90d', '1y']).optional().catch(undefined),
  row: z.string().optional().catch(undefined),
  exits: z.array(z.string()).optional().catch(undefined),
  /** The day PQ-Orbit forks in the Proposals tab; absent means the latest day recorded */
  fork: z.iso.date().optional().catch(undefined),
});
export type OrbitSearch = z.infer<typeof orbitSearchSchema>;

/** Anchor of the table of every holder */
export const HOLDERS_ANCHOR = 'core-holders';
