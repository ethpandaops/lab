import type { Network } from '@/hooks/useConfig';
import { RESOLVED_STATUSES, type FctPeerCountByClClientDaily } from '@/pages/ethereum/clients/api/client-models';
import type { VersionCount } from '@/pages/ethereum/clients/utils/client-versions';
import { normalizeClientName } from '@/utils/ethereum';
import { UNKNOWN_CLIENT } from '@/utils/graffiti';
import { meetsMinVersion } from '@/utils/version';

const HOUR = 3600;
/**
 * How far back a share of blocks looks. Shorter follows updates sooner, and longer is steadier: 12 hours are about 3,600
 * blocks, so chance moves the share by about a point either way.
 */
export const BLOCK_WINDOW_HOURS = 12;
/** An hour has 300 slots. With fewer blocks than this it is still filling up, and too few to show alone */
const MIN_HOUR_BLOCKS = 270;

/** A picture that goes with a fact; `ReleaseFacts` draws them */
export type FactPicture = 'reject-block' | 'shield-validators' | 'off-for-a-while';

/** Something a reader should know about the change, short enough for one line beside its picture */
interface ReleaseFact {
  text: string;
  picture: FactPicture;
}

/** Who has to do what before the change */
interface ReleaseRole {
  who: string;
  todo: string;
}

/** Whether shares are of all stake, or only of the stake whose version can be told */
export type StakeCounted = 'all' | 'known';

/** How past releases of each client spread, for projecting this one from the blocks so far. Shares are 0-1 */
export interface ReleaseProjection {
  /** The first projection, in whole percent of all stake and of the stake that could be told, to see how it did */
  first: { on: string } & Record<StakeCounted, { middle: number; low: number; high: number }>;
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

/** A change consensus clients must be updated for by a date, outside the fork schedule */
export interface RequiredRelease {
  /** The page's URL slug */
  slug: string;
  displayName: string;
  emoji: string;
  /** What the change does, in a sentence */
  description: string;
  /** How much stake it needs, in a sentence */
  goal: string;
  /** Epoch the change activates at, per network name; the release has a page only on these networks */
  epochs: Readonly<Record<string, number>>;
  /** The UTC day the first version with the change came out, where the trend starts */
  since: string;
  /** Projects the updated share up to activation; left out, the page shows only what blocks have shown */
  projection?: ReleaseProjection;
  /** Minimum consensus client version, by normalised client name. Clients without a release yet are left out */
  minVersions: Readonly<Record<string, string>>;
  /** Versions below the minimum that support the change only with a setting a block doesn't show */
  conditionalVersions?: Readonly<Record<string, readonly string[]>>;
  /** Clients without a listed release when this was written; the page sends their users to the list */
  pendingClients?: readonly string[];
  /** The official list of required versions, which can change after this was written */
  versionList: { label: string; href: string };
  facts: readonly ReleaseFact[];
  roles: readonly ReleaseRole[];
  /** Who the client list doesn't cover */
  roleNote?: string;
  links: ReadonlyArray<{ label: string; href: string }>;
}

const REQUIRED_RELEASES: readonly RequiredRelease[] = [
  {
    slug: 'eip-8560',
    displayName: 'Attester slashing pause',
    emoji: '⏸️',
    description: 'From 7 January, updated nodes reject blocks that contain an attester slashing.',
    goal: 'Over half of stake must update to keep one chain.',
    epochs: { mainnet: 501248 },
    since: '2026-12-25',
    projection: {
      first: {
        on: '2026-12-30',
        all: { middle: 35, low: 24, high: 47 },
        known: { middle: 62, low: 42, high: 82 },
      },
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
        { part: 0.121, middle: 0.136, low: 0.251, high: 0.186 },
        { part: 0.242, middle: 0.244, low: 0.443, high: 0.398 },
        { part: 0.363, middle: 0.423, low: 0.702, high: 0.558 },
        { part: 0.484, middle: 0.55, low: 0.732, high: 0.602 },
        { part: 0.605, middle: 0.681, low: 0.906, high: 0.673 },
        { part: 0.726, middle: 0.756, low: 0.97, high: 0.805 },
        { part: 0.846, middle: 0.879, low: 0.949, high: 0.885 },
        { part: 1, middle: 1, low: 1, high: 1 },
      ],
    },
    minVersions: {
      lighthouse: 'v9.0.0',
      prysm: 'v7.5.0',
      teku: '26.12.1',
      nimbus: 'v26.12.1',
      lodestar: 'v2.1.1',
      silver: 'v0.1.0-alpha.33',
    },
    conditionalVersions: { lodestar: ['v2.1.0'] },
    pendingClients: ['grandine', 'ethlambda'],
    versionList: {
      label: 'EF list',
      href: 'https://blog.ethereum.org/en/2026/12/29/cl-upgrade-jan727#client-releases',
    },
    facts: [
      { picture: 'reject-block', text: 'Slashing for conflicting votes pauses, for blocks it stays' },
      { picture: 'shield-validators', text: 'Protects validators if BLS signatures ever weaken' },
      { picture: 'off-for-a-while', text: 'Until the Izar upgrade, expected Q1\u00a02027' },
    ],
    roles: [
      { who: 'Validators', todo: 'Update beacon node and validator client. Keep slashing protection on.' },
      { who: 'Other nodes', todo: 'Update beacon node' },
      { who: 'Everyone else', todo: 'Nothing to do' },
    ],
    roleNote: 'Execution clients: only if consensus is built in',
    links: [
      { label: 'EIP-8560', href: 'https://eips.ethereum.org/EIPS/eip-8560' },
      { label: 'EF announcement', href: 'https://blog.ethereum.org/en/2026/12/29/cl-upgrade-jan727' },
    ],
  },
];

/** The required releases of a network, soonest activation first */
export function getRequiredReleases(network: Pick<Network, 'name'>): Array<RequiredRelease & { epoch: number }> {
  return REQUIRED_RELEASES.flatMap(release => {
    const epoch = release.epochs[network.name];
    return epoch === undefined ? [] : [{ ...release, epoch }];
  }).sort((a, b) => a.epoch - b.epoch);
}

/** The network's required release at a URL slug, whatever its case */
export function getRequiredRelease(
  network: Pick<Network, 'name'>,
  slug: string
): (RequiredRelease & { epoch: number }) | undefined {
  return getRequiredReleases(network).find(release => release.slug === slug.toLowerCase());
}

export type ReleaseState = 'updated' | 'unknown' | 'old';

/** Blocks, or shares of stake, in each state */
export type StateCounts = Record<ReleaseState, number>;

/** A build of a full release with changes of its own, such as v7.5.0+custom */
const CUSTOM_BUILD = /^v?\d+\.\d+\.\d+\+custom$/;

type CheckedRelease = Pick<RequiredRelease, 'minVersions' | 'conditionalVersions'>;

/**
 * Whether blocks came from a client on the required release. A block that names no version, a client without a release
 * yet, a conditional version, or a development build of an older release can't be told. A custom build names the release
 * it is based on, so it counts from the required one on.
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
  if (release.conditionalVersions?.[client]?.includes(row.version)) return 'unknown';
  if (meetsMinVersion(row.version, minVersion)) return 'updated';
  return row.status === 'commit_untagged' ? 'unknown' : 'old';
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

/** A row of the client table: a client with a required version, or every other client together */
export interface ClientReadiness {
  client?: string;
  minVersion?: string;
  counts: StateCounts;
}

export interface TrendPoint {
  /** Unix seconds */
  time: number;
  counts: StateCounts;
}

export interface ReleaseReadinessSummary {
  /** The newest 12 hours of blocks, or the newest day of nodes */
  latest: StateCounts;
  /** Clients with a required version in that time, largest first, then everything else in one row */
  clients: ClientReadiness[];
  /** The 12 hours up to each hour, or each day by its start, oldest first */
  trend: TrendPoint[];
  /** The blocks of each hour alone, by its end, oldest first. Nodes have none */
  hours?: TrendPoint[];
}

/** A summary that leaves out what can't be told, so its shares are of the rest */
export function knownOnly(summary: ReleaseReadinessSummary): ReleaseReadinessSummary {
  const known = (counts: StateCounts): StateCounts => ({ ...counts, unknown: 0 });
  const points = (list: TrendPoint[]): TrendPoint[] =>
    list.map(point => ({ ...point, counts: known(point.counts) })).filter(({ counts }) => totalCount(counts) > 0);
  return {
    latest: known(summary.latest),
    clients: summary.clients.map(row => ({ ...row, counts: known(row.counts) })),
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
  const clientRows = (client?: string): VersionCount[] =>
    latest.filter(row => {
      const name = normalizeClientName(row.client ?? '');
      return client ? name === client : !release.minVersions[name];
    });
  const clients = Object.entries(release.minVersions)
    .map(([client, minVersion]) => ({
      client,
      minVersion,
      counts: countStates(clientRows(client), release),
    }))
    .sort((a, b) => totalCount(b.counts) - totalCount(a.counts));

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
    clients: [...clients, { counts: countStates(clientRows(), release) }],
    trend,
    hours: [...byHour]
      .map(([hour, counts]) => ({ time: hour + HOUR, counts }))
      .filter(({ time, counts }) => time > from + span && time <= to && totalCount(counts) >= MIN_HOUR_BLOCKS)
      .sort((a, b) => a.time - b.time),
  };
}

/** Nodes that look like they run validators, which must custody at least 8 groups; the table joins 5 to 8 */
function validatorNodes(row: FctPeerCountByClClientDaily): number {
  return (row.custody_5_8_peer_count ?? 0) + (row.custody_9_127_peer_count ?? 0) + (row.custody_128_peer_count ?? 0);
}

/** Blocks per client that names itself, by UTC day */
function namedBlocksByDay(rows: VersionCount[]): Map<string, Map<string, number>> {
  const days = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const client = normalizeClientName(row.client ?? '');
    if (!client || client === UNKNOWN_CLIENT) continue;
    const clients = days.get(row.day) ?? new Map<string, number>();
    clients.set(client, (clients.get(client) ?? 0) + row.count);
    days.set(row.day, clients);
  }
  return days;
}

/**
 * Summarises daily node counts as shares of stake: each client's nodes that look like they run validators, split by
 * state, times the client's share of the blocks that name a client that day. Blocks that name none are left out, which
 * takes their stake to be split across clients like the rest. A client with stake but no such nodes can't be told.
 */
export function summariseNodes(
  peers: FctPeerCountByClClientDaily[],
  blocks: VersionCount[],
  release: CheckedRelease
): ReleaseReadinessSummary {
  const nodes = new Map<string, StateCounts>();
  for (const row of peers) {
    const client = normalizeClientName(row.client ?? '');
    const key = `${row.day_start_date}/${client}`;
    const counts = nodes.get(key) ?? { updated: 0, unknown: 0, old: 0 };
    const status = row.release_status ?? '';
    // A version that matches no release is only what the node states
    const resolved = RESOLVED_STATUSES.has(status);
    const version = resolved ? (row.version ?? null) : null;
    const stated = resolved ? undefined : row.version;
    counts[releaseState({ client, version, status, stated }, release)] += validatorNodes(row);
    nodes.set(key, counts);
  }

  const peerDays = new Set(peers.map(row => row.day_start_date));
  const days = [...namedBlocksByDay(blocks)]
    .filter(([day]) => peerDays.has(day))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, clients]) => {
      const total = [...clients.values()].reduce((sum, count) => sum + count, 0);
      const shares = new Map(
        [...clients].map(([client, count]): [string, StateCounts] => {
          const stake = count / total;
          const seen = nodes.get(`${day}/${client}`);
          const seenTotal = seen ? totalCount(seen) : 0;
          if (!seen || seenTotal === 0) return [client, { updated: 0, unknown: stake, old: 0 }];
          return [
            client,
            {
              updated: (stake * seen.updated) / seenTotal,
              unknown: (stake * seen.unknown) / seenTotal,
              old: (stake * seen.old) / seenTotal,
            },
          ];
        })
      );
      return { day, shares };
    });

  const add = (shares: StateCounts[]): StateCounts =>
    shares.reduce(
      (sum, share) => ({
        updated: sum.updated + share.updated,
        unknown: sum.unknown + share.unknown,
        old: sum.old + share.old,
      }),
      { updated: 0, unknown: 0, old: 0 }
    );
  const latest = days.at(-1)?.shares ?? new Map<string, StateCounts>();
  const clients = Object.entries(release.minVersions)
    .map(([client, minVersion]) => ({ client, minVersion, counts: latest.get(client) ?? add([]) }))
    .sort((a, b) => totalCount(b.counts) - totalCount(a.counts));
  const others = [...latest].filter(([client]) => !release.minVersions[client]).map(([, share]) => share);

  return {
    latest: add([...latest.values()]),
    clients: [...clients, { counts: add(others) }],
    trend: days.map(({ day, shares }) => ({
      time: Date.parse(`${day}T00:00:00Z`) / 1000,
      counts: add([...shares.values()]),
    })),
  };
}
