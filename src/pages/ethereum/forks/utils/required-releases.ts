import type { Network } from '@/hooks/useConfig';
import type { VersionCount } from '@/pages/ethereum/clients/utils/client-versions';
import type { ExternalResource } from '@/pages/ethereum/forks/components/ForkShared';
import { normalizeClientName } from '@/utils/ethereum';
import { meetsMinVersion } from '@/utils/version';

const HOUR = 3600;
const DAY = 86400;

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
  links: ExternalResource[];
}

const REQUIRED_RELEASES: readonly RequiredRelease[] = [
  {
    slug: 'eip-8560',
    displayName: 'Attester slashing pause',
    emoji: '⏸️',
    description:
      'Updated nodes reject blocks that contain an attester slashing. More than half of the stake must update for this to work safely.',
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

export type ReleaseState = 'updated' | 'unknown' | 'old';

/** Blocks in each state */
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

export function totalBlocks(counts: StateCounts): number {
  return counts.updated + counts.unknown + counts.old;
}

/** Blocks per state over the rows */
function countStates(rows: VersionCount[], release: CheckedRelease): StateCounts {
  const counts: StateCounts = { updated: 0, unknown: 0, old: 0 };
  for (const row of rows) counts[releaseState(row, release)] += row.count;
  return counts;
}

/** A row of the client table: a client with a required version, or the blocks of every other client */
export interface ClientReadiness {
  client?: string;
  minVersion?: string;
  counts: StateCounts;
}

export interface ReleaseReadinessSummary {
  /** The 24 hours up to `to` */
  latest: StateCounts;
  /** Clients with a required version by blocks in those 24 hours, most first, then every other block in one row */
  clients: ClientReadiness[];
  /** The 24 hours up to each hour, oldest first */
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
    .sort((a, b) => totalBlocks(b.counts) - totalBlocks(a.counts));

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
    if (totalBlocks(counts) > 0) trend.push({ time, counts });
  }

  return {
    latest: countStates(lastDay, release),
    clients: [...clients, { counts: countStates(clientRows(), release) }],
    trend,
  };
}
