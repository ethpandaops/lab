import {
  DEFAULT_CORE_SIZE,
  DEFAULT_COUNT_ROLE,
  FORK_DATES,
  splitRoleOf,
  type CoreSize,
  type CountRole,
  type CountView,
} from '@/pages/ethereum/pqai/orbit/constants';
import { formatDayLabel } from '@/utils/time';

import { LARGEST, RUNS, type SimulationParams } from './simulation';

const DAY_MS = 86_400_000;

/** Max effective balances the fork can bring: today's, and the 8,192 ETH of the Izar spec */
export const MAX_BALANCES = [2048, 8192] as const;
export type MaxBalance = (typeof MAX_BALANCES)[number];

/** Everything a reader can set. Paces and shares are percentages, so links read plainly */
export interface Scenario {
  /** How many of the 20 largest merge, picked at random in each run */
  top: number;
  /** The organisations that merge, in place of a random pick */
  who: string[] | null;
  /** Percent of its stake each of the largest merges */
  stake: number;
  /** Chance, in percent, that any other withdrawal address merges */
  rest: number;
  fork: string;
  consolidations: number;
  deposits: number;
  exits: number;
  /** Max effective balance after the fork */
  cap: MaxBalance;
  core: CoreSize;
  by: CountRole;
}

export const DEFAULT_SCENARIO: Scenario = {
  top: 10,
  who: null,
  stake: 100,
  rest: 50,
  fork: FORK_DATES[0].day,
  consolidations: 100,
  deposits: 100,
  exits: 100,
  cap: 8192,
  core: DEFAULT_CORE_SIZE,
  by: DEFAULT_COUNT_ROLE,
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
  s.who || s.stake !== 100 ? undefined : PRESETS.find(p => p.top === s.top && p.rest === s.rest);

/** The settings under "More assumptions" */
const MORE_KEYS = ['stake', 'consolidations', 'deposits', 'exits', 'cap', 'core'] as const;
export const changedCount = (s: Scenario): number => MORE_KEYS.filter(k => s[k] !== DEFAULT_SCENARIO[k]).length;

export const isDefault = (s: Scenario): boolean =>
  JSON.stringify({ ...s, by: null }) === JSON.stringify({ ...DEFAULT_SCENARIO, by: null });

/** Whether who merges is settled, so every run comes out the same */
export const isCertain = (s: Scenario): boolean =>
  (s.who !== null || s.top === 0 || s.top === LARGEST) && (s.rest === 0 || s.rest === 100);

/** What the simulation is asked for, with validators from `day` */
export function paramsOf(s: Scenario, day: string): SimulationParams {
  return {
    days: Math.max(0, Math.round((Date.parse(s.fork) - Date.parse(day)) / DAY_MS)),
    consolidationPace: s.consolidations / 100,
    entryPace: s.deposits / 100,
    exitPace: s.exits / 100,
    mergers: s.who ?? s.top,
    mergedShare: s.stake / 100,
    othersChance: s.rest / 100,
    maxBalanceEth: s.cap,
    coreSize: s.core,
  };
}

/** How a scenario counts holders */
export const viewOf = ({ by }: Scenario): CountView => ({ by, splitBy: splitRoleOf(by), split: [] });

/** How many of the largest merge, whichever way they were set */
export const mergerCount = (s: Scenario): number => s.who?.length ?? s.top;

const forkLabel = (day: string): string => FORK_DATES.find(d => d.day === day)?.short ?? formatDayLabel(day);

/** Each setting under "More assumptions", and the fork date, as a short label */
const DIFFERENCES: Array<(s: Scenario) => string> = [
  s => forkLabel(s.fork),
  s => `core of ${s.core.toLocaleString('en-US')}`,
  s => `${s.cap.toLocaleString('en-US')} ETH max`,
  s => `${s.stake}% of stake`,
  s => `consolidations ${s.consolidations}%`,
  s => `deposits ${s.deposits}%`,
  s => `exits ${s.exits}%`,
];

/** Who merges, and with a scenario beside it, the other settings that set them apart */
export function scenarioName(s: Scenario, beside: Scenario | null): string {
  const who = PRESETS.find(p => !s.who && p.top === s.top && p.rest === s.rest)?.label;
  const differences = beside ? DIFFERENCES.filter(text => text(s) !== text(beside)).map(text => text(s)) : [];
  return [who ?? `${mergerCount(s)} of ${LARGEST} merge, others ${s.rest}%`, ...differences].join(', ');
}

/** The runs' name when nothing is compared */
export const runsLabel = (s: Scenario): string => `${forkLabel(s.fork)}, ${RUNS} runs`;

/** The headline's condition, such as "If 10 of the 20 largest stakers merge" */
export function condition(s: Scenario): string {
  const n = mergerCount(s);
  if (n === 0 && s.rest === 0) return 'If nobody merges at the fork';
  if (n === LARGEST && s.rest === 100 && s.stake === 100) return 'If everyone merges';
  if (n === 0) return `If none of the ${LARGEST} largest stakers merge`;
  if (s.who) return n === 1 ? 'If the staker you chose merges' : `If the ${n} stakers you chose merge`;
  if (n === LARGEST) return `If all ${LARGEST} of the largest stakers merge`;
  if (n === LARGEST / 2) return `If half of the ${LARGEST} largest stakers merge`;
  return n === 1
    ? `If one of the ${LARGEST} largest stakers merges`
    : `If ${n} of the ${LARGEST} largest stakers merge`;
}

/** Runs by how many holders it takes, most common first; null is runs where named holders fall short */
export function tally(needed: Array<number | null>): Array<{ holders: number | null; runs: number }> {
  const counts = new Map<number | null, number>();
  for (const n of needed) counts.set(n, (counts.get(n) ?? 0) + 1);
  return [...counts].map(([holders, runs]) => ({ holders, runs })).sort((a, b) => b.runs - a.runs);
}

const holdersText = (n: number): string => `${n} ${n === 1 ? 'holder' : 'holders'}`;

/** The headline's answer, such as "it takes 2 holders to stop finality in every run" */
export function answer(needed: Array<number | null>, certain: boolean): string {
  const top = tally(needed)[0];
  if (!top) return '';
  const often = top.runs === needed.length ? ' in every run' : ` in ${top.runs} of ${needed.length} runs`;
  const when = certain ? '' : often;
  return top.holders === null
    ? `no group of known holders can stop finality${when}`
    : `it takes ${holdersText(top.holders)} to stop finality${when}`;
}

/** A holder count's label: "2 holders", or "None" when every known holder together falls short */
export const holdersLabel = (n: number | null): string => (n === null ? 'None' : holdersText(n));
