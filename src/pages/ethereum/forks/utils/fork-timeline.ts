import type { ComponentType } from 'react';
import { ArrowTrendingUpIcon, KeyIcon, ShieldCheckIcon } from '@heroicons/react/24/outline';
import type { ConsensusFork, Network } from '@/hooks/useConfig';
import { epochToTimestamp, FORK_METADATA, SECONDS_PER_SLOT, SLOTS_PER_EPOCH } from '@/utils/beacon';
import { getForkSlug, getNetworkBPOs, getNetworkForks, getUpgradeName } from '@/utils/forks';
import { tracksBlsValidators } from './bls-validators';
import { FAR_FUTURE, FORK_NAMES, plannedFork, type ForkStanding, type PlannedForkName } from './planned-forks';
import { getRequiredReleases, type RequiredRelease } from './required-releases';

const DAY = 86400;
/** The average month, so a span counts the months a calendar would */
const MONTH = 30.4375 * DAY;

/** A fork's emoji, or an icon for a change that has none */
type Picture = string | ComponentType<{ className?: string }>;

/** A fork, a blob limit or a required client release of a network */
export interface NetworkChange {
  kind: 'fork' | 'blobs' | 'release';
  /** Consensus fork name, such as "fulu", or the slug of the change's page */
  id: string;
  name: string;
  /** A fork's consensus name, when it goes by another */
  consensusName?: string;
  executionName?: string;
  /** The change's page; left out when it has none */
  slug?: string;
  picture: Picture;
  /** What it does, in a sentence */
  description?: string;
  /** What the road says it does, in fewer words where it can */
  summary?: string;
  /** Left out while only a day or an hour is known */
  epoch?: number;
  /** Unix seconds, and the middle of the day for a target. Left out without a date */
  at?: number;
  /** Past once another of its kind has replaced it */
  standing: ForkStanding | 'past';
  /** Seconds from activation until its replacement, or until now */
  liveFor: number;
  /** Set for a required client release */
  release?: RequiredRelease;
}

/** The forks a network's schedule can name that Lab has no page for */
const LATER_FORKS: Readonly<Record<'heze' | 'izar', { picture: Picture; summary: string }>> = {
  heze: { picture: KeyIcon, summary: "Starts recording validators' post-quantum keys." },
  izar: { picture: ShieldCheckIcon, summary: 'Validators switch to post-quantum signatures.' },
};
const GLAMSTERDAM = { picture: FORK_METADATA.gloas.emoji, summary: 'Block builders join the protocol.' };

const EPOCH = SECONDS_PER_SLOT * SLOTS_PER_EPOCH;

/**
 * The forks with an agreed date: the network's schedule, and the confirmed dates in lab-backend's config until it has
 * them. A fork starts with an epoch, so such a date stands for the first one from then on. It is rough when it isn't the
 * start of one, as a day without a time isn't.
 */
function agreedForks(network: Network): Record<string, ConsensusFork & { isRough?: boolean }> {
  const planned = (network.planned_forks ?? [])
    .filter(fork => fork.confirmed)
    .map(({ name, timestamp }) => {
      const epochs = (timestamp - network.genesis_time) / EPOCH;
      return [name, { epoch: Math.ceil(epochs), isRough: !Number.isInteger(epochs) }];
    });
  const scheduled = Object.entries(network.forks.consensus ?? {}).filter(([, fork]) => fork && fork.epoch < FAR_FUTURE);
  return Object.fromEntries([...planned, ...scheduled]);
}

type ForkText = Pick<
  NetworkChange,
  'id' | 'name' | 'consensusName' | 'executionName' | 'slug' | 'picture' | 'description' | 'summary'
>;

/**
 * Every fork, blob limit and required client release of a network at `now` (Unix seconds), in order of activation. A
 * fork without a date keeps its place between the forks around it.
 */
export function getNetworkChanges(network: Network, now: number): NetworkChange[] {
  const agreed = agreedForks(network);
  const dated = { ...network, forks: { ...network.forks, consensus: agreed } } as Network;
  const timing = (
    epoch: number,
    replacedAt = Infinity
  ): Pick<NetworkChange, 'epoch' | 'at' | 'standing' | 'liveFor'> => {
    const at = epochToTimestamp(epoch, network.genesis_time);
    const until = epochToTimestamp(replacedAt, network.genesis_time);
    return {
      epoch,
      at,
      standing: at > now ? 'scheduled' : until > now ? 'live' : 'past',
      liveFor: Math.max(0, Math.min(until, now) - at),
    };
  };

  const known = getNetworkForks(dated).map(fork => ({
    epoch: fork.epoch,
    text: {
      id: fork.name,
      name: getUpgradeName(fork),
      consensusName: fork.combinedName && fork.displayName,
      executionName: fork.executionName,
      slug: fork.name === 'phase0' || network.forks.consensus?.[fork.name] ? getForkSlug(fork) : undefined,
      picture: fork.emoji,
      description: fork.description,
      summary: fork.name === 'gloas' ? GLAMSTERDAM.summary : fork.description,
    } satisfies ForkText,
  }));
  const isPlanned = (name: string): boolean => !!network.planned_forks?.some(fork => fork.name === name);
  const later = (['heze', 'izar'] as const)
    .filter(name => agreed[name])
    .map(name => ({
      epoch: agreed[name]!.epoch,
      text: {
        id: name,
        name: FORK_NAMES[name],
        picture: LATER_FORKS[name].picture,
        // A devnet's fork can hold other changes than the one planned for the network in the config
        ...(isPlanned(name) && { description: LATER_FORKS[name].summary, summary: LATER_FORKS[name].summary }),
      } satisfies ForkText,
    }));
  const withEpoch = [...known, ...later];
  const forks = withEpoch.map(
    ({ epoch, text }, i): NetworkChange => ({
      kind: 'fork',
      ...text,
      ...timing(epoch, withEpoch[i + 1]?.epoch),
      ...(agreed[text.id]?.isRough && { epoch: undefined }),
    })
  );
  const targets = (Object.keys(FORK_NAMES) as PlannedForkName[])
    .filter(name => !agreed[name] && isPlanned(name))
    .map((name): NetworkChange => {
      const { standing, at } = plannedFork(network, name, now);
      const { picture, summary } = name === 'gloas' ? GLAMSTERDAM : LATER_FORKS[name];
      return { kind: 'fork', id: name, name: FORK_NAMES[name], picture, summary, standing, at, liveFor: 0 };
    });

  const bpos = getNetworkBPOs(dated);
  const blobLimits = [...(network.blob_schedule ?? [])].sort((a, b) => a.epoch - b.epoch);
  const blobs = blobLimits.map(({ epoch, max_blobs_per_block }, i): NetworkChange => {
    const slug = bpos.find(bpo => bpo.epoch === epoch)?.slug;
    const description = `Up to ${max_blobs_per_block} blobs per block.`;
    return {
      kind: 'blobs',
      id: slug ?? `blobs-${epoch}`,
      name: slug?.toUpperCase() ?? 'Blob limit',
      slug,
      picture: ArrowTrendingUpIcon,
      description,
      summary: description,
      ...timing(epoch, blobLimits[i + 1]?.epoch),
    };
  });
  const releases = getRequiredReleases(network).map(
    (release): NetworkChange => ({
      kind: 'release',
      id: release.slug,
      name: release.displayName,
      slug: release.slug,
      picture: release.icon,
      description: release.description,
      summary: release.description,
      release,
      ...timing(release.epoch, release.pause && agreed[release.pause.until.fork]?.epoch),
    })
  );

  let latest = 0;
  const inOrder = [...forks, ...targets].map(change => {
    latest = Math.max(latest, change.at ?? latest);
    return { change, order: latest };
  });
  return [...inOrder, ...[...blobs, ...releases].map(change => ({ change, order: change.at ?? 0 }))]
    .sort((a, b) => a.order - b.order)
    .map(({ change }) => change);
}

/** A page about one EIP, on the road under the fork it belongs to */
export type EipPage = { kind: 'release'; change: NetworkChange } | { kind: 'bls-validators' };

export interface RoadStop {
  change: NetworkChange;
  eips: EipPage[];
}

/**
 * The road from the fork that is live to the last one planned. An EIP's page is under its fork while that is still to
 * come and under the live fork from then on. A required release is a stop of its own until it starts.
 */
export function getRoad(network: Network, changes: readonly NetworkChange[]): RoadStop[] {
  const live = changes.find(({ kind, standing }) => kind === 'fork' && standing === 'live');
  const coming = changes.filter(
    ({ kind, slug, standing }) => standing !== 'live' && standing !== 'past' && (kind !== 'blobs' || slug)
  );
  const started = changes.filter(({ kind, standing }) => kind === 'release' && standing === 'live');
  const blsHome = coming.find(({ id }) => id === 'heze') ?? live;
  return [...(live ? [live] : []), ...coming].map(change => ({
    change,
    eips: [
      ...(change === live ? started.map(release => ({ kind: 'release' as const, change: release })) : []),
      ...(change === blsHome && tracksBlsValidators(network) ? [{ kind: 'bls-validators' as const }] : []),
    ],
  }));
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
