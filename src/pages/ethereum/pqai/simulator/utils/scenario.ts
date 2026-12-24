import { DEFAULT_CORE_SIZE, FORK_DATES, MAX_EFFECTIVE_BALANCE_ETH } from '@/pages/ethereum/pqai/orbit/constants';
import { SPEC, specEth } from '@/utils/consensus-spec';
import { formatDayLabel } from '@/utils/time';

import type { CountBy, Decider } from './owners';
import { LARGEST, RUNS, type MergerCount, type SimulationParams } from './simulation';

const DAY_MS = 86_400_000;

/** Max effective balances the fork can bring: today's, and the 8,192 ETH of the Izar spec */
export const MAX_BALANCES = [MAX_EFFECTIVE_BALANCE_ETH, specEth(SPEC.MAX_EFFECTIVE_BALANCE_IZAR)] as const;

/** Whose share of the core the page counts, each with the words for one and many of them and what they have a say in */
export const VIEWS = [
  { id: 'owner', label: 'ETH owner', does: 'Decides who merges', one: 'owner', many: 'owners' },
  {
    id: 'organisation',
    label: 'Organisation',
    does: 'Holds the stake, decides who merges',
    one: 'organisation',
    many: 'organisations',
  },
  {
    id: 'operator_organisation',
    label: 'Operator',
    does: 'Holds the keys that vote',
    one: 'operator',
    many: 'operators',
  },
] as const satisfies ReadonlyArray<{ id: CountBy; label: string; does: string; one: string; many: string }>;
export const viewInfo = (id: CountBy): (typeof VIEWS)[number] => VIEWS.find(v => v.id === id) ?? VIEWS[0];

/** Everything a reader can set. Paces and shares are percentages, so links read plainly */
export interface Scenario {
  /** How many of the 20 largest merge, and which: a random pick in each run, or the ones at either end of the list */
  top: number;
  pick: MergerCount['pick'];
  /** The ones that merge by name, in place of a count */
  who: string[] | null;
  /** Percent of its stake each of the largest merges, and the ones that merge another percentage */
  stake: number;
  shares: Record<string, number>;
  /** Chance, in percent, that any other withdrawal address merges */
  rest: number;
  fork: string;
  consolidations: number;
  deposits: number;
  exits: number;
  /** What deposits and exits are a percentage of: what we expect until the fork, or the last month's pace in older links */
  flow: SimulationParams['flow'];
  /** Days stakers have to register the new key every validator needs, unless all of them make it */
  register: number | 'all';
  /** Max effective balance after the fork */
  cap: number;
  core: number;
  /** Validators outside the core drawn to vote with it each epoch */
  orbit: number;
  /** Whether each of Lido's node operators counts, and decides, on its own */
  lido: 'one' | 'split';
  /** Whether Lido's community module merges like any other stake, or stays apart */
  csm: 'apart' | 'merges';
  runs: number;
  /** Draws another set of runs */
  seed: number;
  by: CountBy;
  /** Who decides on merging. The view sets it, but an operator view opened from an older link can have organisations decide */
  decider: Decider;
}

/** How far runs stray from the model before the fork. `pnpm simulator:backtest` prints how often each spread held */
export const SPREAD = 0.1;

/** The last day a fork can be set to */
export const LAST_FORK_DAY = '2028-12-31';
/**
 * When stakers should be able to register new keys: `EF_PLAN_URL` aims to deploy the contract in mid-January, which isn't
 * decided yet. The default gives them from then to the fork
 */
export const REGISTERING_OPENS = '2027-01-15';

/**
 * Limits of the settings a reader types in. Today's core is known up to `core.max` validators, and the spec's signatures
 * a block leave room for 14,336 in the core and the orbit together
 */
export const LIMITS = {
  core: { min: 1024, max: 12_000 },
  orbit: { min: 1, max: 2048 },
  runs: { min: 50, max: 2000 },
  seed: { min: 0, max: 999_999 },
} as const;

export const DEFAULT_SCENARIO: Scenario = {
  top: 10,
  pick: 'random',
  who: null,
  stake: 100,
  shares: {},
  rest: 50,
  fork: FORK_DATES[0].day,
  consolidations: 100,
  deposits: 100,
  exits: 100,
  flow: 'expected',
  register: 105,
  cap: MAX_BALANCES[1],
  core: DEFAULT_CORE_SIZE,
  orbit: SPEC.ORBIT_SIZE,
  lido: 'one',
  csm: 'apart',
  runs: RUNS,
  seed: 0,
  by: 'owner',
  decider: 'owner',
};

/** Who merges, by name. A preset sets only these, so it never undoes a fork date or a core size */
export const PRESETS = [
  { id: 'nobody', label: 'Nobody merges', top: 0, rest: 0 },
  { id: 'half', label: 'Half merge', top: 10, rest: 50 },
  { id: 'largest', label: 'Only the largest', top: LARGEST, rest: 0 },
  { id: 'everyone', label: 'Everyone merges', top: LARGEST, rest: 100 },
] as const;
export type Preset = (typeof PRESETS)[number];

export const presetOf = (s: Scenario): Preset | undefined =>
  s.who || s.stake !== 100 || s.pick !== 'random' || Object.keys(s.shares).length > 0
    ? undefined
    : PRESETS.find(p => p.top === s.top && p.rest === s.rest);

/** The tabs under "Advanced", and the settings in each */
export const ADVANCED = [
  { id: 'stakers', label: 'Stakers', keys: ['who', 'pick', 'stake', 'shares', 'lido', 'csm'] },
  { id: 'pace', label: 'Pace', keys: ['consolidations', 'deposits', 'exits', 'flow', 'register'] },
  { id: 'core', label: 'Core', keys: ['cap', 'core', 'orbit'] },
  { id: 'runs', label: 'Runs', keys: ['runs', 'seed'] },
] as const satisfies ReadonlyArray<{ id: string; label: string; keys: ReadonlyArray<keyof Scenario> }>;
export type AdvancedTab = (typeof ADVANCED)[number]['id'];

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
export const changedIn = (s: Scenario, tab: AdvancedTab): number =>
  (ADVANCED.find(t => t.id === tab)?.keys ?? []).filter(k => !same(s[k], DEFAULT_SCENARIO[k])).length;
export const changedCount = (s: Scenario): number => ADVANCED.reduce((sum, t) => sum + changedIn(s, t.id), 0);

export const isDefault = (s: Scenario): boolean =>
  JSON.stringify(s) === JSON.stringify(withView(DEFAULT_SCENARIO, s.by));

const daysBetween = (from: string, to: string): number =>
  Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS));

/** What the simulation is asked for, with validators from `day` and Glamsterdam on `glamsterdam` */
export function paramsOf(s: Scenario, day: string, glamsterdam: string): SimulationParams {
  return {
    days: daysBetween(day, s.fork),
    spread: SPREAD,
    glamsterdam: daysBetween(day, glamsterdam),
    decider: s.decider,
    splitLido: s.lido === 'split',
    communityMerges: s.csm === 'merges',
    consolidationPace: s.consolidations / 100,
    entryPace: s.deposits / 100,
    exitPace: s.exits / 100,
    flow: s.flow,
    mergers: s.who ?? { count: s.top, pick: s.pick },
    mergedShare: s.stake / 100,
    mergedShares: Object.fromEntries(Object.entries(s.shares).map(([id, percent]) => [id, percent / 100])),
    othersChance: s.rest / 100,
    registerDays: s.register === 'all' ? null : s.register,
    maxBalanceEth: s.cap,
    coreSize: s.core,
    seed: s.seed,
  };
}

/** The view a reader switches to. Whoever it counts decides, except that owners do where it counts operators */
export const withView = (s: Scenario, by: CountBy): Scenario => ({
  ...s,
  by,
  decider: by === 'operator_organisation' ? 'owner' : by,
});

/** Epochs until a validator outside the core is drawn to vote, on average, out of `validators` at the fork */
export const epochsBetweenTurns = (s: Scenario, validators: number): number =>
  Math.max(1, (validators - s.core) / s.orbit);

/** How many of the largest merge, whichever way they were set */
export const mergerCount = (s: Scenario): number => s.who?.length ?? s.top;

/** How much of their stake the largest merge, when that isn't all of it */
export function mergedText(s: Scenario): string {
  if (Object.keys(s.shares).length > 0) return ' with the shares you set';
  return s.stake === 100 ? '' : ` with ${s.stake}% of their stake`;
}

const forkLabel = (day: string): string => FORK_DATES.find(d => d.day === day)?.short ?? formatDayLabel(day);

/** Each setting past who merges, as a short label */
const DIFFERENCES: Array<(s: Scenario) => string> = [
  s => forkLabel(s.fork),
  s => `core of ${s.core.toLocaleString('en-US')}`,
  s => `${s.cap.toLocaleString('en-US')} ETH max`,
  s => `${s.stake}% of stake`,
  s => (Object.keys(s.shares).length > 0 ? 'own merge shares' : 'one merge share'),
  s => (s.lido === 'split' ? 'Lido split' : 'Lido as one'),
  s => (s.csm === 'merges' ? 'community module merges' : 'community module apart'),
  s => `${s.runs.toLocaleString('en-US')} runs`,
  s => `seed ${s.seed}`,
  s => `consolidations ${s.consolidations}%`,
  s => (s.register === 'all' ? 'everyone registers' : `${s.register} days to register`),
  s => `deposits ${s.deposits}%`,
  s => `exits ${s.exits}%`,
  s => (s.flow === 'lastMonth' ? "last month's pace" : 'expected pace'),
];

/** Who merges, and with a scenario beside it, the other settings that set them apart */
export function scenarioName(s: Scenario, beside: Scenario | null): string {
  const picked = s.who || s.pick === 'random' ? '' : `${s.pick} `;
  const who = PRESETS.find(p => !s.who && !picked && p.top === s.top && p.rest === s.rest)?.label;
  const differences = beside ? DIFFERENCES.filter(text => text(s) !== text(beside)).map(text => text(s)) : [];
  return [who ?? `${picked}${mergerCount(s)} of ${LARGEST} merge, others ${s.rest}%`, ...differences].join(', ');
}

/** Runs by how many holders it takes, most common first; null is runs where named holders fall short */
export function tally(needed: Array<number | null>): Array<{ holders: number | null; runs: number }> {
  const counts = new Map<number | null, number>();
  for (const n of needed) counts.set(n, (counts.get(n) ?? 0) + 1);
  return [...counts].map(([holders, runs]) => ({ holders, runs })).sort((a, b) => b.runs - a.runs);
}

/** The most common holder counts for ⅓, ½ and ⅔ */
export const usualCounts = (needed: Array<Array<number | null>>): Array<number | null> =>
  [0, 1, 2].map(t => tally(needed.map(n => n[t] ?? null))[0]?.holders ?? null);

/** How many runs take `count` holders for one of ⅓, ½ and ⅔, as "472 of 1,000" or "all 1,000" */
export const runsGiving = (needed: Array<Array<number | null>>, threshold: number, count: number | null): string => {
  const runs = needed.filter(n => (n[threshold] ?? null) === count).length;
  const all = needed.length.toLocaleString('en-US');
  return runs === needed.length ? `all ${all}` : `${runs.toLocaleString('en-US')} of ${all}`;
};

/** "2 owners", in the view's own words */
export const countOf = (n: number, by: CountBy): string => {
  const { one, many } = viewInfo(by);
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
};
