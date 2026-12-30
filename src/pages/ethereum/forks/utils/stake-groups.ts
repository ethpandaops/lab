import type { VersionCount } from '@/pages/ethereum/clients/utils/client-versions';
import { UNATTRIBUTED } from '@/pages/ethereum/entities/utils/labels';
import { normalizeClientName } from '@/utils/ethereum';
import {
  releaseState,
  totalCount,
  type ReleaseState,
  type RequiredRelease,
  type StakeCounted,
  type StateCounts,
} from './required-releases';

/** How many operators get a group of their own */
export const NAMED_OPERATORS = 12;
/** With fewer known blocks than this, a group that hides most of its versions can't be told */
const MIN_KNOWN_BLOCKS = 20;

export type GroupedBy = 'client' | 'operator';

/** Blocks that share a client, an operator and a state */
export interface StakeCell {
  /** A client with a required version, else undefined */
  client?: string;
  /** The operator organisation, when known */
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
  /** Too few of its blocks say what they ran to count only those */
  isHidden: boolean;
}

/** Adds up blocks by client, operator and state */
export function toStakeCells(
  rows: VersionCount[],
  release: Pick<RequiredRelease, 'minVersions' | 'conditionalVersions'>
): StakeCell[] {
  const cells = new Map<string, StakeCell>();
  for (const row of rows) {
    const name = normalizeClientName(row.client ?? '');
    const client = release.minVersions[name] ? name : undefined;
    const operator = row.operator === UNATTRIBUTED ? undefined : row.operator;
    const state = releaseState(row, release);
    const key = [client, operator, state].join('|');
    const cell = cells.get(key) ?? { client, operator, state, count: 0 };
    cell.count += row.count;
    cells.set(key, cell);
  }
  return [...cells.values()];
}

/**
 * Blocks by client, or by the operators with the most stake, largest first and then everything else. `shares` gives each
 * one's share of stake; without it a group's share of blocks stands in. The groups and their order don't depend on which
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
  const ranked = [...byId]
    .map(([id, all]) => ({ id, all, share: shares?.get(id) ?? totalCount(all) / total }))
    .sort((a, b) => b.share - a.share);
  const named = by === 'operator' ? ranked.slice(0, NAMED_OPERATORS) : ranked;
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
    const isHidden = known < MIN_KNOWN_BLOCKS && all.unknown > known;
    const counts = isHidden ? { updated: 0, unknown: 0, old: 0 } : { ...all, unknown: 0 };
    return [{ id, all, share, counts, isHidden }];
  });
}
