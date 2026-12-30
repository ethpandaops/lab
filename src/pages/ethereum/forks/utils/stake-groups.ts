import type { VersionCount } from '@/pages/ethereum/clients/utils/client-versions';
import { AGGREGATE_ENTITIES } from '@/pages/ethereum/entities/utils/labels';
import { normalizeClientName } from '@/utils/ethereum';
import {
  BLOCK_WINDOW_HOURS,
  releaseState,
  totalCount,
  type ReleaseState,
  type RequiredRelease,
  type StakeCounted,
  type StateCounts,
  type TrendPoint,
} from './required-releases';

/** The part (0-1) of all stake an operator needs for a group of its own */
export const MIN_SHARE = 0.005;
/** Owners whose stake several operators run, which would look small if it were split between them */
export const SPLIT_OWNERS: ReadonlySet<string> = new Set(['lido', 'bitmine', 'etherfi']);
/** How many operators or clients at most get a layer of their own in the build-up */
const NAMED_LAYERS = 10;
/** The share (0-1) of all counted blocks a layer of its own needs, or it is too thin to see */
const MIN_LAYER = 0.002;
/** Days the build-up goes back at most, so each keeps a readable width */
const MAX_DAYS = 21;
const DAY = 86400;
const HOUR = 3600;
/** A group with a smaller part (0-1) of its blocks known than this can't be told */
const MIN_KNOWN = 0.4;

export type GroupedBy = 'client' | 'operator';

/** Blocks that share a client, an operator and a state */
export interface StakeCell {
  /** A client with a required version, else undefined */
  client?: string;
  /** Who runs the validators, or the owner they are counted under; see `holderOf` */
  operator?: string;
  state: ReleaseState;
  count: number;
}

export interface StakeGroup {
  /** The client or operator; undefined for everything without a group of its own */
  id?: string;
  /** Share (0-1) of all stake, whichever stake the counts are of */
  share: number;
  /** The blocks counted, by state */
  counts: StateCounts;
  /** All its blocks, by state */
  all: StateCounts;
  /** Too few of its blocks can be told to count only those */
  isHidden: boolean;
}

/**
 * The operators' rows, with the clients' in place of any hour where the two count different blocks, so they add up to
 * what clients do. Those blocks have no operator. `covered` is the part (0-1) of the blocks whose operators are known.
 */
export function withOperators(
  clientRows: VersionCount[],
  operatorRows: VersionCount[]
): { rows: VersionCount[]; covered: number } {
  const byHour = (rows: VersionCount[]): Map<number, number> => {
    const counts = new Map<number, number>();
    for (const { time, count } of rows) counts.set(time, (counts.get(time) ?? 0) + count);
    return counts;
  };
  const [clients, operators] = [byHour(clientRows), byHour(operatorRows)];
  const matches = ({ time }: VersionCount): boolean => clients.get(time) === operators.get(time);
  const sum = (rows: VersionCount[]): number => rows.reduce((total, { count }) => total + count, 0);
  const matched = operatorRows.filter(matches);
  return {
    rows: [...matched, ...clientRows.filter(row => !matches(row))],
    covered: sum(matched) / Math.max(1, sum(clientRows)),
  };
}

type CheckedRelease = Pick<RequiredRelease, 'minVersions' | 'exceptions'>;

const clientOf = (row: VersionCount, release: CheckedRelease): string | undefined => {
  const name = normalizeClientName(row.client ?? '');
  return release.minVersions[name] ? name : undefined;
};

/**
 * Who stake is counted under in the operator view: its owner when several operators run it, else whoever runs it, else whose it is when no one knows who
 * runs it. Undefined when neither is known.
 */
export function holderOf(owner: string | undefined, operator: string | undefined): string | undefined {
  if (owner && SPLIT_OWNERS.has(owner)) return owner;
  return [operator, owner].find(id => id && !AGGREGATE_ENTITIES.has(id));
}

/** Adds up blocks by client, operator and state */
export function toStakeCells(rows: VersionCount[], release: CheckedRelease): StakeCell[] {
  const cells = new Map<string, StakeCell>();
  for (const row of rows) {
    const client = clientOf(row, release);
    const operator = holderOf(row.entity, row.operator);
    const state = releaseState(row, release);
    const key = [client, operator, state].join('|');
    const cell = cells.get(key) ?? { client, operator, state, count: 0 };
    cell.count += row.count;
    cells.set(key, cell);
  }
  return [...cells.values()];
}

/**
 * Blocks by client, or by every operator with enough stake, largest first and then everything else. `shares` gives each
 * one's share of stake, and names those whose validators made no block; without it a group's share of blocks stands in.
 * The groups and their order don't depend on which
 * stake counts, so nothing trades places when the reader switches.
 */
export function groupStake(
  cells: readonly StakeCell[],
  by: GroupedBy,
  stake: StakeCounted,
  shares?: ReadonlyMap<string, number>
): StakeGroup[] {
  const byId = new Map<string, StateCounts>();
  const rest: StateCounts = { updated: 0, unknown: 0, old: 0 };
  let total = 0;
  for (const cell of cells) {
    const id = cell[by];
    const counts = id === undefined ? rest : (byId.get(id) ?? { updated: 0, unknown: 0, old: 0 });
    counts[cell.state] += cell.count;
    total += cell.count;
    if (id !== undefined) byId.set(id, counts);
  }
  for (const [id, share] of shares ?? []) {
    if (share >= MIN_SHARE && !byId.has(id) && !AGGREGATE_ENTITIES.has(id)) {
      byId.set(id, { updated: 0, unknown: 0, old: 0 });
    }
  }
  const ranked = [...byId]
    .map(([id, all]) => ({ id, all, share: shares?.get(id) ?? totalCount(all) / total }))
    .sort((a, b) => b.share - a.share);
  const named = by === 'operator' ? ranked.filter(({ share }) => share >= MIN_SHARE) : ranked;
  for (const { all } of ranked.slice(named.length)) {
    for (const state of ['updated', 'unknown', 'old'] as const) rest[state] += all[state];
  }
  const groups: Array<Pick<StakeGroup, 'id' | 'all' | 'share'>> = [...named];
  if (totalCount(rest) > 0) {
    groups.push({ all: rest, share: 1 - named.reduce((sum, { share }) => sum + share, 0) });
  }
  return groups.flatMap(({ id, all, share }) => {
    const known = all.updated + all.old;
    if (stake === 'all') return [{ id, all, share, counts: all, isHidden: false }];
    if (id === undefined && known === 0) return [];
    const isHidden = known < MIN_KNOWN * totalCount(all);
    const counts = isHidden ? { updated: 0, unknown: 0, old: 0 } : { ...all, unknown: 0 };
    return [{ id, all, share, counts, isHidden }];
  });
}

/** The trend at the end of each UTC day, and its newest point */
export function dayEnds(trend: readonly TrendPoint[]): TrendPoint[] {
  return trend.filter(({ time }, i) => i === trend.length - 1 || (i > 0 && time % DAY === 0)).slice(-MAX_DAYS);
}

/** What one client or operator adds to the newest updated share, and how much of it was already there before */
export interface BuildUpBand {
  /** The client or operator; undefined for everything without a band of its own */
  id?: string;
  /** Share (0-1) of all counted blocks at each trend point. It never falls, and ends at the newest share */
  shares: number[];
}

/** Each share, or the lowest that follows it: the part of the newest one that was there for good by then */
function lasting(shares: readonly number[]): number[] {
  let lowest = Infinity;
  return shares.map((_, i) => (lowest = Math.min(lowest, shares[shares.length - 1 - i]!))).reverse();
}

/**
 * How the newest updated share built up, by the clients or operators that make up most of it, largest first, and then
 * everything else. The bands add up to the newest share.
 */
export function buildUp(
  trend: readonly TrendPoint[],
  rows: readonly VersionCount[],
  release: CheckedRelease,
  by: GroupedBy
): BuildUpBand[] {
  const byId = new Map<string, Map<number, number>>();
  for (const row of rows) {
    const id = by === 'client' ? clientOf(row, release) : holderOf(row.entity, row.operator);
    if (id === undefined || releaseState(row, release) !== 'updated') continue;
    const blocks = byId.get(id) ?? new Map<number, number>();
    for (let windowEnd = 1; windowEnd <= BLOCK_WINDOW_HOURS; windowEnd++) {
      const time = row.time + windowEnd * HOUR;
      blocks.set(time, (blocks.get(time) ?? 0) + row.count);
    }
    byId.set(id, blocks);
  }
  const newest = trend.at(-1);
  if (!newest) return [];
  const named = [...byId]
    .filter(([, blocks]) => (blocks.get(newest.time) ?? 0) >= MIN_LAYER * totalCount(newest.counts))
    .sort(([, a], [, b]) => b.get(newest.time)! - a.get(newest.time)!)
    .slice(0, NAMED_LAYERS)
    .map(([id, blocks]) => ({
      id,
      shares: trend.map(({ time, counts }) => (blocks.get(time) ?? 0) / totalCount(counts)),
    }));
  const rest = trend.map(({ counts }, i) =>
    Math.max(0, counts.updated / totalCount(counts) - named.reduce((sum, { shares }) => sum + shares[i]!, 0))
  );
  const bands: BuildUpBand[] = rest.at(-1)! > 1e-9 ? [...named, { shares: rest }] : named;
  return bands.map(({ id, shares }) => ({ id, shares: lasting(shares) }));
}
