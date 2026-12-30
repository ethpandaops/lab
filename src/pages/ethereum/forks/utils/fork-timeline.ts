import type { Network } from '@/hooks/useConfig';
import { epochToTimestamp } from '@/utils/beacon';
import { getNetworkBPOs, getNetworkForks, type ForkInfo } from '@/utils/forks';
import { getRequiredReleases, type RequiredRelease } from './required-releases';

const DAY = 86400;
/** The average month, so a span counts the months a calendar would */
const MONTH = 30.4375 * DAY;

interface ChangeTiming {
  epoch: number;
  /** Unix seconds */
  at: number;
  /** Whether it has activated and nothing of its kind has replaced it */
  isLive: boolean;
  isUpcoming: boolean;
  /** Seconds from activation until its replacement, or until now; 0 while upcoming or when replaced at once */
  liveFor: number;
}

export type ForkChange = ChangeTiming & { kind: 'fork'; fork: ForkInfo };
/** A new blob limit. It has a page, at `slug`, when it came on its own and not with a fork */
export type BlobChange = ChangeTiming & { kind: 'blobs'; maxBlobs: number; slug: string | null };
type ReleaseChange = ChangeTiming & { kind: 'release'; release: RequiredRelease };
export type NetworkChange = ForkChange | BlobChange | ReleaseChange;

/**
 * Every fork, blob limit and required client release of a network, oldest first.
 */
export function getNetworkChanges(network: Network, currentEpoch: number): NetworkChange[] {
  const toTimestamp = (epoch: number): number => epochToTimestamp(epoch, network.genesis_time);
  const timing = (epoch: number, replacedAt = Infinity): ChangeTiming => ({
    epoch,
    at: toTimestamp(epoch),
    isUpcoming: epoch > currentEpoch,
    isLive: epoch <= currentEpoch && currentEpoch < replacedAt,
    liveFor: Math.max(0, toTimestamp(Math.min(replacedAt, currentEpoch)) - toTimestamp(epoch)),
  });

  const forks = getNetworkForks(network, currentEpoch);
  const bpos = getNetworkBPOs(network, currentEpoch);
  const blobLimits = [...(network.blob_schedule ?? [])].sort((a, b) => a.epoch - b.epoch);
  return [
    ...forks.map((fork, i): ForkChange => ({ kind: 'fork', fork, ...timing(fork.epoch, forks[i + 1]?.epoch) })),
    ...blobLimits.map(
      ({ epoch, max_blobs_per_block }, i): BlobChange => ({
        kind: 'blobs',
        maxBlobs: max_blobs_per_block,
        slug: bpos.find(bpo => bpo.epoch === epoch)?.slug ?? null,
        ...timing(epoch, blobLimits[i + 1]?.epoch),
      })
    ),
    ...getRequiredReleases(network).map(
      ({ epoch, ...release }): ReleaseChange => ({ kind: 'release', release, ...timing(epoch) })
    ),
  ].sort((a, b) => a.epoch - b.epoch);
}

/** "5 hours", "12 days", "7 months", "2 years 3 months": a span in whole units, to the nearest month from 60 days on */
export function formatLiveFor(seconds: number): string {
  const plural = (value: number, unit: string): string => `${value} ${unit}${value === 1 ? '' : 's'}`;
  if (seconds < DAY) return plural(Math.floor(seconds / 3600), 'hour');
  if (seconds < 60 * DAY) return plural(Math.floor(seconds / DAY), 'day');
  const months = Math.round(seconds / MONTH);
  if (months < 24) return plural(months, 'month');
  const rest = months % 12;
  return [plural(Math.floor(months / 12), 'year'), rest > 0 && plural(rest, 'month')].filter(Boolean).join(' ');
}
