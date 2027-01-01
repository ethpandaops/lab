import type { ComponentType } from 'react';
import { PauseIcon } from '@heroicons/react/24/solid';
import type { Network } from '@/hooks/useConfig';
import type { VersionCount } from '@/pages/ethereum/clients/utils/client-versions';
import { normalizeClientName } from '@/utils/ethereum';
import { formatShare } from '@/utils/number';
import { meetsMinVersion } from '@/utils/version';

const HOUR = 3600;
/**
 * How far back a share of blocks looks. Shorter follows updates sooner, and longer is steadier: 12 hours are about 3,600
 * blocks, so chance moves the share by about a point either way.
 */
export const BLOCK_WINDOW_HOURS = 12;
const SLOTS_PER_HOUR = 300;
/** An hour with fewer blocks than this is still filling up, and has too few to show alone. Testnets miss up to 60 slots */
const MIN_HOUR_BLOCKS = 225;
/** Below this part (0-1) of slots, missed ones are too few to change what a share of blocks says about stake */
const MIN_MISSED = 0.05;

/** A picture that goes with a role; `ReleasePicture` draws them */
export type ReleasePictureName = 'update-both' | 'update-node' | 'goes-on';

/** A rule the change pauses from its activation until an upgrade */
interface ReleasePause {
  rule: string;
  /** The upgrade that ends it. `fork` is its consensus name in the fork schedule */
  until: { fork: string; name: string; when: string };
}

/** Whether a kind of reader has to update, and what */
interface ReleaseRole {
  picture: ReleasePictureName;
  /** In the reader's words */
  who: string;
  mustUpdate: boolean;
  todo: string;
}

/** Whether shares are of all stake, or only of the stake whose version can be told */
export type StakeCounted = 'all' | 'known';

/** How past releases of each client spread, for projecting this one from the blocks so far. Shares are 0-1 */
export interface ReleaseProjection {
  /** The first projection, in whole percent of all stake and of the stake that could be told, to see how it did */
  first: { on: string } & Record<StakeCounted, { middle: number; low: number; high: number }>;
  /** When the oldest past release the pace comes from was out, such as "April 2025" */
  releasesSince: string;
  /** The required versions the pace was worked out for. With any other there is no projection */
  versions: Readonly<Record<string, string>>;
  /** First versions of a client that blocks could be told by when its past releases spread */
  readableFrom: Readonly<Record<string, string>>;
  /** Share of blocks whose version could be checked then */
  checkable: number;
  /**
   * From each UTC time to activation: the part of a client's stake still to update that does, and how far the updated
   * share of checkable stake ended below and above in 8 of 10 tests on past releases
   */
  pace: ReadonlyArray<{ at: string; closes: Readonly<Record<string, number>>; low: number; high: number }>;
  /** What a required date adds to that share, `days` before activation, falling to nothing at it */
  push: { days: number; middle: number; low: number; high: number };
  /** Part of the way to the finish, and to the edges of its range, at each part of the time left */
  path: ReadonlyArray<{ part: number; middle: number; low: number; high: number }>;
}

export type ReleaseState = 'updated' | 'unknown' | 'old';

/** What a required release sets for each network it activates on */
interface NetworkRelease {
  /** Epoch the change activates at */
  epoch: number;
  /** Minimum consensus client version, by normalised client name. Clients without a release yet are left out */
  minVersions: Readonly<Record<string, string>>;
  /** Versions below the minimum that don't count as old, by client: some apply the change here, others only may */
  exceptions?: Readonly<Record<string, Readonly<Record<string, ReleaseState>>>>;
  /** Clients without a listed release when this was written; the page sends their users to the list */
  pendingClients?: readonly string[];
  /** Projects the updated share up to activation; left out, the page shows only what blocks have shown */
  projection?: ReleaseProjection;
}

/** A change consensus clients must be updated for by a date, outside the fork schedule, as it is on one network */
export interface RequiredRelease extends NetworkRelease {
  /** The page's URL slug */
  slug: string;
  displayName: string;
  /** Drawn beside its name on the Forks page */
  icon: ComponentType<{ className?: string }>;
  /** What the change does, in a sentence */
  description: string;
  /** The UTC day the first version with the change came out, where the trend starts */
  since: string;
  /** The official list of required versions, which can change after this was written */
  versionList: { label: string; href: string };
  /** What the change does and why, in a sentence */
  change: string;
  /** Left out when the change isn't a pause */
  pause?: ReleasePause;
  roles: readonly ReleaseRole[];
  links: ReadonlyArray<{ label: string; href: string }>;
}

/** A required release before it is read for one network; it has a page only on its `networks`, keyed by name */
type ReleaseConfig = Omit<RequiredRelease, keyof NetworkRelease> & {
  networks: Readonly<Record<string, NetworkRelease>>;
};

const EIP_8560_VERSIONS = {
  lighthouse: 'v9.0.0',
  prysm: 'v7.5.0',
  teku: '26.12.1',
  nimbus: 'v26.12.1',
  lodestar: 'v2.1.1',
  silver: 'v0.1.0-alpha.33',
  ethlambda: 'v3.0.0',
};
const EIP_8560_TESTNET = {
  minVersions: { ...EIP_8560_VERSIONS, grandine: '3.0.0' },
  exceptions: { lodestar: { 'v2.1.0': 'updated', 'v2.1.0-rc.2': 'updated', 'v2.1.0-rc.1': 'updated' } },
} satisfies Partial<NetworkRelease>;

const REQUIRED_RELEASES: readonly ReleaseConfig[] = [
  {
    slug: 'eip-8560',
    displayName: 'Attester slashing pause',
    icon: PauseIcon,
    description: 'Updated nodes reject blocks that contain an attester slashing.',
    networks: {
      mainnet: {
        epoch: 501248,
        minVersions: EIP_8560_VERSIONS,
        // v2.1.0 applies the change on mainnet only when started with `--network mainnet`
        exceptions: { lodestar: { 'v2.1.0': 'unknown' } },
        pendingClients: ['grandine'],
        projection: {
          first: {
            on: '2026-12-30',
            all: { middle: 35, low: 24, high: 47 },
            known: { middle: 62, low: 42, high: 82 },
          },
          releasesSince: 'April 2025',
          versions: { lighthouse: 'v9.0.0', prysm: 'v7.5.0', teku: '26.12.1', nimbus: 'v26.12.1', lodestar: 'v2.1.1' },
          readableFrom: { prysm: 'v7.1.5' },
          checkable: 0.569,
          pace: [
            {
              at: '2026-12-30T00:00Z',
              closes: { lighthouse: 0.374, prysm: 0.37, teku: 0.382, nimbus: 0.233 },
              low: -0.126,
              high: 0.199,
            },
            {
              at: '2026-12-31T00:00Z',
              closes: { lighthouse: 0.318, prysm: 0.33, teku: 0.333, nimbus: 0.217 },
              low: -0.117,
              high: 0.196,
            },
            {
              at: '2027-01-01T00:00Z',
              closes: { lighthouse: 0.317, prysm: 0.306, teku: 0.29, nimbus: 0.206 },
              low: -0.096,
              high: 0.183,
            },
            {
              at: '2027-01-02T00:00Z',
              closes: { lighthouse: 0.18, prysm: 0.26, teku: 0.285, nimbus: 0.159 },
              low: -0.083,
              high: 0.161,
            },
            {
              at: '2027-01-03T00:00Z',
              closes: { lighthouse: 0.154, prysm: 0.219, teku: 0.22, nimbus: 0.145 },
              low: -0.057,
              high: 0.117,
            },
            {
              at: '2027-01-04T00:00Z',
              closes: { lighthouse: 0.083, prysm: 0.169, teku: 0.161, nimbus: 0.117 },
              low: -0.053,
              high: 0.108,
            },
            {
              at: '2027-01-05T00:00Z',
              closes: { lighthouse: 0.075, prysm: 0.136, teku: 0.104, nimbus: 0.097 },
              low: -0.048,
              high: 0.09,
            },
            {
              at: '2027-01-06T00:00Z',
              closes: { lighthouse: 0.02, prysm: 0.057, teku: 0.069, nimbus: 0.069 },
              low: -0.031,
              high: 0.058,
            },
            {
              at: '2027-01-07T00:00Z',
              closes: { lighthouse: 0, prysm: 0, teku: 0, nimbus: 0.013 },
              low: -0.022,
              high: 0.015,
            },
          ],
          push: { days: 8.27, middle: 0.1, low: 0.02, high: 0.1 },
          path: [
            { part: 0, middle: 0, low: 0, high: 0 },
            { part: 0.121, middle: 0.136, low: 0.348, high: 0.348 },
            { part: 0.242, middle: 0.244, low: 0.492, high: 0.492 },
            { part: 0.363, middle: 0.423, low: 0.702, high: 0.558 },
            { part: 0.484, middle: 0.55, low: 0.732, high: 0.602 },
            { part: 0.605, middle: 0.681, low: 0.906, high: 0.673 },
            { part: 0.726, middle: 0.756, low: 0.97, high: 0.805 },
            { part: 0.846, middle: 0.879, low: 0.949, high: 0.885 },
            { part: 1, middle: 1, low: 1, high: 1 },
          ],
        },
      },
      hoodi: { epoch: 148672, ...EIP_8560_TESTNET },
      sepolia: { epoch: 373880, ...EIP_8560_TESTNET },
    },
    since: '2026-12-25',
    versionList: {
      label: 'EF list',
      href: 'https://blog.ethereum.org/en/2026/12/29/cl-upgrade-jan727#client-releases',
    },
    change:
      "EIP-8560 protects honest validators from being slashed over forged votes, if today's signatures ever weaken.",
    pause: {
      rule: 'Automatic slashing for conflicting votes',
      until: { fork: 'izar', name: 'Izar upgrade', when: 'expected Q1 2027' },
    },
    roles: [
      {
        picture: 'update-both',
        who: 'I run validators',
        mustUpdate: true,
        todo: 'Update your beacon node and validator client. Keep slashing protection on.',
      },
      { picture: 'update-node', who: 'I run a node', mustUpdate: true, todo: 'Update your beacon node.' },
      { picture: 'goes-on', who: 'I hold ETH or stake through a service', mustUpdate: false, todo: 'Nothing to do.' },
    ],
    links: [
      { label: 'EIP-8560', href: 'https://eips.ethereum.org/EIPS/eip-8560' },
      { label: 'EF announcement', href: 'https://blog.ethereum.org/en/2026/12/29/cl-upgrade-jan727' },
    ],
  },
];

/** The required releases of a network, soonest activation first */
export function getRequiredReleases(network: Pick<Network, 'name'>): RequiredRelease[] {
  return REQUIRED_RELEASES.flatMap(({ networks, ...release }) => {
    const own = networks[network.name];
    return own ? [{ ...release, ...own }] : [];
  }).sort((a, b) => a.epoch - b.epoch);
}

/** The network's required release at a URL slug, whatever its case */
export function getRequiredRelease(network: Pick<Network, 'name'>, slug: string): RequiredRelease | undefined {
  return getRequiredReleases(network).find(release => release.slug === slug.toLowerCase());
}

/** Blocks, or shares of stake, in each state */
export type StateCounts = Record<ReleaseState, number>;

/** A build of a full release with changes of its own, such as v7.5.0+custom */
const CUSTOM_BUILD = /^v?\d+\.\d+\.\d+\+custom$/;

type CheckedRelease = Pick<RequiredRelease, 'minVersions' | 'exceptions'>;

/**
 * Whether blocks came from a client on the required release. A block that names no version, a client without a release
 * yet, or a development build of an older release can't be told. A custom build names the release it is based on, so it
 * counts from the required one on.
 */
export function releaseState(
  row: Pick<VersionCount, 'client' | 'version' | 'status' | 'stated'>,
  release: CheckedRelease
): ReleaseState {
  const client = normalizeClientName(row.client ?? '');
  const minVersion = release.minVersions[client];
  if (!minVersion) return 'unknown';
  if (!row.version) {
    return CUSTOM_BUILD.test(row.stated ?? '') && meetsMinVersion(row.stated ?? '', minVersion) ? 'updated' : 'unknown';
  }
  const exception = release.exceptions?.[client]?.[row.version];
  if (exception) return exception;
  if (meetsMinVersion(row.version, minVersion)) return 'updated';
  return row.status === 'commit_untagged' ? 'unknown' : 'old';
}

/** The part (0-1) of the slots in the rows' hours that have no block, when it is enough to matter */
export function missedSlots(rows: VersionCount[]): number | undefined {
  const slots = new Set(rows.map(({ time }) => time)).size * SLOTS_PER_HOUR;
  const missed = 1 - rows.reduce((sum, { count }) => sum + count, 0) / slots;
  return missed >= MIN_MISSED ? missed : undefined;
}

/** Sum of the three states */
export function totalCount(counts: StateCounts): number {
  return counts.updated + counts.unknown + counts.old;
}

/** Blocks per state over the rows */
function countStates(rows: VersionCount[], release: CheckedRelease): StateCounts {
  const counts: StateCounts = { updated: 0, unknown: 0, old: 0 };
  for (const row of rows) counts[releaseState(row, release)] += row.count;
  return counts;
}

/**
 * The updated share (0-1) as a percent to `digits` decimals. Just under half it is rounded down, because half decides
 * whether the change takes effect.
 */
export function formatUpdatedShare(share: number, digits = 1): string {
  return formatShare(share < 0.5 ? Math.min(share, 0.5 - 10 ** -(digits + 2)) : share, digits);
}

export interface TrendPoint {
  /** Unix seconds */
  time: number;
  counts: StateCounts;
}

export interface ReleaseReadinessSummary {
  /** The newest 12 hours of blocks */
  latest: StateCounts;
  /** The 12 hours up to each hour, oldest first */
  trend: TrendPoint[];
  /** The blocks of each hour alone, by its end, oldest first */
  hours?: TrendPoint[];
}

/** A summary that leaves out what can't be told, so its shares are of the rest */
export function knownOnly(summary: ReleaseReadinessSummary): ReleaseReadinessSummary {
  const known = (counts: StateCounts): StateCounts => ({ ...counts, unknown: 0 });
  const points = (list: TrendPoint[]): TrendPoint[] =>
    list.map(point => ({ ...point, counts: known(point.counts) })).filter(({ counts }) => totalCount(counts) > 0);
  return {
    latest: known(summary.latest),
    trend: points(summary.trend),
    hours: summary.hours && points(summary.hours),
  };
}

/**
 * Summarises hourly block counts over [`from`, `to`), both on the hour. Trend points start 12 hours after `from`, so
 * each covers a whole window.
 */
export function summariseReadiness(
  rows: VersionCount[],
  release: CheckedRelease,
  from: number,
  to: number
): ReleaseReadinessSummary {
  const span = BLOCK_WINDOW_HOURS * HOUR;
  const latest = rows.filter(row => row.time >= to - span && row.time < to);

  const byHour = new Map<number, StateCounts>();
  for (const row of rows) {
    const counts = byHour.get(row.time) ?? { updated: 0, unknown: 0, old: 0 };
    counts[releaseState(row, release)] += row.count;
    byHour.set(row.time, counts);
  }
  const trend: TrendPoint[] = [];
  for (let time = from + span; time <= to; time += HOUR) {
    const counts: StateCounts = { updated: 0, unknown: 0, old: 0 };
    for (let hour = time - span; hour < time; hour += HOUR) {
      const hourCounts = byHour.get(hour);
      if (!hourCounts) continue;
      counts.updated += hourCounts.updated;
      counts.unknown += hourCounts.unknown;
      counts.old += hourCounts.old;
    }
    if (totalCount(counts) > 0) trend.push({ time, counts });
  }

  return {
    latest: countStates(latest, release),
    trend,
    hours: [...byHour]
      .map(([hour, counts]) => ({ time: hour + HOUR, counts }))
      .filter(({ time, counts }) => time > from + span && time <= to && totalCount(counts) >= MIN_HOUR_BLOCKS)
      .sort((a, b) => a.time - b.time),
  };
}
