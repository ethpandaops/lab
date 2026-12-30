import type { Network } from '@/hooks/useConfig';
import { RESOLVED_STATUSES, type FctPeerCountByClClientDaily } from '@/pages/ethereum/clients/api/client-models';
import type { VersionCount } from '@/pages/ethereum/clients/utils/client-versions';
import type { ExternalResource } from '@/pages/ethereum/forks/components/ForkShared';
import { normalizeClientName } from '@/utils/ethereum';
import { UNKNOWN_CLIENT } from '@/utils/graffiti';
import { meetsMinVersion } from '@/utils/version';

const HOUR = 3600;
const DAY = 86400;

/** A picture that goes with a fact; `ReleaseFacts` draws them */
export type FactPicture = 'reject-block' | 'shield-validators' | 'one-rule-off' | 'one-chain';

/** Something a reader should know about the change, in a sentence or two */
interface ReleaseFact {
  title: string;
  text: string;
  picture: FactPicture;
}

/** A stretch of the change's life, in order */
interface ReleasePhase {
  when: string;
  state: string;
  /** Whether what the change turns off is on */
  on: boolean;
}

/** Who has to do what before the change */
interface ReleaseRole {
  who: string;
  todo: string;
  mustUpdate: boolean;
}

/** A change consensus clients must be updated for by a date, outside the fork schedule */
export interface RequiredRelease {
  /** The page's URL slug */
  slug: string;
  displayName: string;
  emoji: string;
  description: string;
  /** Epoch the change activates at, per network name; the release has a page only on these networks */
  epochs: Readonly<Record<string, number>>;
  /** Minimum consensus client version, by normalised client name. Clients without a release yet are left out */
  minVersions: Readonly<Record<string, string>>;
  /** Versions below the minimum that support the change only with a setting a block doesn't show */
  conditionalVersions?: Readonly<Record<string, readonly string[]>>;
  /** Clients whose release with the change is still to come */
  pendingClients?: readonly string[];
  facts: readonly ReleaseFact[];
  /** What the change turns off, and when */
  timeline: { title: string; phases: readonly ReleasePhase[] };
  roles: readonly ReleaseRole[];
  /** Who the client list doesn't cover */
  roleNote?: string;
  links: ExternalResource[];
}

const REQUIRED_RELEASES: readonly RequiredRelease[] = [
  {
    slug: 'eip-8560',
    displayName: 'Attester slashing pause',
    emoji: '⏸️',
    description:
      'From 7 January, updated nodes reject blocks that contain an attester slashing. For this to work safely, more than half of the stake must update.',
    epochs: { mainnet: 501248 },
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
    facts: [
      {
        picture: 'reject-block',
        title: 'What changes',
        text: 'Updated nodes reject any block that contains an attester slashing, and ignore attester slashings sent on their own.',
      },
      {
        picture: 'shield-validators',
        title: 'Why',
        text: 'A precaution. If BLS signatures were ever weakened, one forged proof could slash many honest validators at once.',
      },
      {
        picture: 'one-rule-off',
        title: 'What stays the same',
        text: 'Proposer slashings stay on, and finality needs as much stake as before. Keep slashing protection enabled.',
      },
      {
        picture: 'one-chain',
        title: 'Why more than half',
        text: 'With a majority, nodes that haven’t updated still follow the same chain. Without one, updated nodes could stop following the chain.',
      },
    ],
    timeline: {
      title: 'Attester slashings',
      phases: [
        { when: 'Until 7 January', state: 'On', on: true },
        { when: 'From 7 January', state: 'Paused', on: false },
        { when: 'From the Izar upgrade', state: 'On again, expected in Q1 2027', on: true },
      ],
    },
    roles: [
      { who: 'You run validators', todo: 'Update your beacon node and your validator client', mustUpdate: true },
      { who: 'You run a node without validators', todo: 'Update your beacon node', mustUpdate: true },
      { who: 'Everyone else', todo: 'Nothing to do', mustUpdate: false },
    ],
    roleNote: 'Execution clients don’t need an update for this, unless yours has a built-in consensus client.',
    links: [
      {
        label: 'Ethereum Foundation announcement',
        href: 'https://blog.ethereum.org/en/2026/12/29/cl-upgrade-jan727',
        description: 'Client releases and what node operators need to do',
      },
      {
        label: 'EIP-8560',
        href: 'https://eips.ethereum.org/EIPS/eip-8560',
        description: 'Temporarily Disable Attester Slashings specification',
      },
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

type CheckedRelease = Pick<RequiredRelease, 'minVersions' | 'conditionalVersions'>;

/**
 * Whether blocks came from a client on the required release. A block that names no version, a client without a release
 * yet, a conditional version, or a development build of an older release can't be told.
 */
export function releaseState(
  row: Pick<VersionCount, 'client' | 'version' | 'status'>,
  release: CheckedRelease
): ReleaseState {
  const client = normalizeClientName(row.client ?? '');
  const minVersion = release.minVersions[client];
  if (!minVersion || !row.version) return 'unknown';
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

export interface ReleaseReadinessSummary {
  /** The newest 24 hours, or the newest day */
  latest: StateCounts;
  /** Clients with a required version in that time, largest first, then everything else in one row */
  clients: ClientReadiness[];
  /** The 24 hours up to each hour, or each day by its start, oldest first */
  trend: Array<{ time: number; counts: StateCounts }>;
}

/**
 * Summarises hourly block counts over [`from`, `to`), both on the hour. Trend points start 24 hours after `from`, so
 * each covers a whole day.
 */
export function summariseReadiness(
  rows: VersionCount[],
  release: CheckedRelease,
  from: number,
  to: number
): ReleaseReadinessSummary {
  const lastDay = rows.filter(row => row.time >= to - DAY && row.time < to);
  const clientRows = (client?: string): VersionCount[] =>
    lastDay.filter(row => {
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
  const trend: ReleaseReadinessSummary['trend'] = [];
  for (let time = from + DAY; time <= to; time += HOUR) {
    const counts: StateCounts = { updated: 0, unknown: 0, old: 0 };
    for (let hour = time - DAY; hour < time; hour += HOUR) {
      const hourCounts = byHour.get(hour);
      if (!hourCounts) continue;
      counts.updated += hourCounts.updated;
      counts.unknown += hourCounts.unknown;
      counts.old += hourCounts.old;
    }
    if (totalCount(counts) > 0) trend.push({ time, counts });
  }

  return {
    latest: countStates(lastDay, release),
    clients: [...clients, { counts: countStates(clientRows(), release) }],
    trend,
  };
}

/** Nodes that custody at least the 8 groups a node with validators must */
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
    // A version that matches no release is only what the node states, so it can't be told, as with blocks
    const version = RESOLVED_STATUSES.has(status) ? (row.version ?? null) : null;
    counts[releaseState({ client, version, status }, release)] += validatorNodes(row);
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
