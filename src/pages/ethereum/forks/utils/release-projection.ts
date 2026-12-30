import type { VersionCount } from '@/pages/ethereum/clients/utils/client-versions';
import { normalizeClientName } from '@/utils/ethereum';
import { meetsMinVersion } from '@/utils/version';
import {
  BLOCK_WINDOW_HOURS,
  releaseState,
  totalCount,
  type ReleaseProjection,
  type RequiredRelease,
  type StateCounts,
} from './required-releases';

const HOUR = 3600;
const DAY = 86400;
const SLOTS_PER_HOUR = 300;
/** Clients are weighted by the blocks of this many hours, as in the tests the pace comes from */
const WEIGHT_HOURS = 48;
/** The part of all slots a window needs a block for. Below it, hours are missing */
const MIN_COVERAGE = 0.8;
/** Fewer blocks than this say too little about a client */
const MIN_CLIENT_BLOCKS = 20;
/** How far (0-1) the checkable share may be from what the pace was worked out on before versions must read differently */
const MAX_CHECKABLE_DRIFT = 0.1;

/** Shares of all stake (0-1) expected at a time */
export interface ForecastPoint {
  /** Unix seconds */
  time: number;
  middle: number;
  low: number;
  high: number;
}

/** The value on a straight line between the two entries around `at`, or that of the first or last beyond them */
function between<T>(
  entries: readonly T[],
  at: number,
  position: (entry: T) => number,
  value: (entry: T) => number
): number {
  const next = entries.findIndex(entry => position(entry) > at);
  if (next <= 0) return value(next === 0 ? entries[0]! : entries.at(-1)!);
  const [a, b] = [entries[next - 1]!, entries[next]!];
  return value(a) + ((value(b) - value(a)) * (at - position(a))) / (position(b) - position(a));
}

/** Whether a block's version could be read in the past releases the pace comes from */
function isComparable(row: VersionCount, { versions, readableFrom }: ReleaseProjection): boolean {
  const client = normalizeClientName(row.client ?? '');
  if (!versions[client] || !row.version || row.commit?.length === 2) return false;
  return !readableFrom[client] || meetsMinVersion(row.version, readableFrom[client]);
}

/**
 * The updated share at each UTC midnight from `to` to activation, and at activation: each client closes the rest of its
 * gap as its past releases did over the same days. Undefined when the blocks up to `to` can't carry it, such as with
 * hours missing, or when a required version changed since the pace was worked out.
 */
export function projectRelease(
  rows: VersionCount[],
  release: RequiredRelease,
  to: number,
  activatesAt: number
): ForecastPoint[] | undefined {
  const { projection } = release;
  if (!projection || to >= activatesAt) return undefined;
  const { versions, pace, push, path, checkable } = projection;
  if (Object.entries(versions).some(([client, version]) => release.minVersions[client] !== version)) return undefined;

  const count = (hours: number, matches: (row: VersionCount) => boolean = () => true): StateCounts => {
    const counts: StateCounts = { updated: 0, unknown: 0, old: 0 };
    for (const row of rows) {
      if (row.time < to - hours * HOUR || row.time >= to || !matches(row)) continue;
      counts[releaseState(row, release)] += row.count;
    }
    return counts;
  };
  const known = ({ updated, old }: StateCounts): number => updated + old;
  const comparable = (row: VersionCount): boolean => isComparable(row, projection);

  const all = count(BLOCK_WINDOW_HOURS);
  const total = totalCount(all);
  const covered = (hours: number, blocks: number): boolean => blocks >= hours * SLOTS_PER_HOUR * MIN_COVERAGE;
  if (!covered(BLOCK_WINDOW_HOURS, total) || !covered(WEIGHT_HOURS, totalCount(count(WEIGHT_HOURS)))) return undefined;
  const compared = count(BLOCK_WINDOW_HOURS, comparable);
  const share = known(compared) / total;
  if (Math.abs(share - checkable) > MAX_CHECKABLE_DRIFT) return undefined;

  const read = (value: (row: (typeof pace)[number]) => number): number =>
    between(pace, to, row => Date.parse(row.at) / 1000, value);
  const clients = Object.keys(pace[0]?.closes ?? {}).map(client => {
    const own = (row: VersionCount): boolean => normalizeClientName(row.client ?? '') === client && comparable(row);
    const counts = count(BLOCK_WINDOW_HOURS, own);
    const updated = counts.updated / known(counts);
    return {
      blocks: known(counts),
      weight: known(count(WEIGHT_HOURS, own)),
      finish: updated + (1 - updated) * read(row => row.closes[client] ?? 0),
    };
  });
  if (clients.some(({ blocks }) => blocks < MIN_CLIENT_BLOCKS)) return undefined;
  const weight = clients.reduce((sum, client) => sum + client.weight, 0);
  const finish = clients.reduce((sum, client) => sum + client.finish * client.weight, 0) / weight;

  // Updated stake outside the comparison counts as it is, so the line starts where the measured share is
  const outside = (all.updated - compared.updated) / total;
  const left = (activatesAt - to) / DAY / push.days;
  const now = all.updated / total;
  // Clients are weighted over two days and the share over half a day, which near the end could put the finish below it
  const middle = Math.max(now, outside + share * (finish + push.middle * left));
  const end = {
    middle,
    low: outside + share * (finish + read(row => row.low) + push.low * left),
    high: Math.max(middle, outside + share * (finish + read(row => row.high) + push.high * left)),
  };
  const point = (time: number): ForecastPoint => {
    const part = (time - to) / (activatesAt - to);
    const walked = (value: (step: (typeof path)[number]) => number): number =>
      between(path, part, step => step.part, value);
    const center = now + (end.middle - now) * walked(step => step.middle);
    return {
      time,
      middle: center,
      low: center - (end.middle - end.low) * walked(step => step.low),
      high: center + (end.high - end.middle) * walked(step => step.high),
    };
  };
  const times = [to];
  for (let day = (Math.floor(to / DAY) + 1) * DAY; day < activatesAt; day += DAY) times.push(day);
  return [...times, activatesAt].map(point);
}
