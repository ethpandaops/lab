import { useMemo, type ComponentType, type JSX, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { ChevronRightIcon } from '@heroicons/react/16/solid';
import { ArrowTrendingUpIcon, KeyIcon, NoSymbolIcon, ShieldCheckIcon } from '@heroicons/react/24/outline';
import { fctValidatorCountByCredentialTypeDailyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { Container } from '@/components/Layout/Container';
import { Card } from '@/components/Layout/Card';
import { Header } from '@/components/Layout/Header';
import { useBeaconClock } from '@/hooks/useBeaconClock';
import type { Network } from '@/hooks/useConfig';
import { useNetwork } from '@/hooks/useNetwork';
import { useNow } from '@/hooks/useNow';
import { Activation } from '@/pages/ethereum/forks/components/ForkShared';
import { StakeBar } from '@/pages/ethereum/forks/components/ReleaseReadiness/StakeBar';
import { useReleaseReadiness } from '@/pages/ethereum/forks/hooks/useReleaseReadiness';
import { BLS_VALIDATORS_NAME } from '@/pages/ethereum/forks/utils/bls-validators';
import { getNetworkChanges, formatLiveFor, type NetworkChange } from '@/pages/ethereum/forks/utils/fork-timeline';
import { formatDay } from '@/pages/ethereum/forks/utils/format-day';
import { daysUntil, plannedFork } from '@/pages/ethereum/forks/utils/planned-forks';
import { getRequiredReleases, totalCount, type StateCounts } from '@/pages/ethereum/forks/utils/required-releases';
import { FORK_METADATA, epochToTimestamp } from '@/utils/beacon';
import { getForkSlug, getUpgradeName } from '@/utils/forks';
import { formatTimestamp } from '@/utils/time';

const params = new URLSearchParams(window.location.search);
const option = params.get('o') ?? 'a';
const isMore = params.has('more');
const at = params.get('at');
if (at && !(window as { shifted?: boolean }).shifted) {
  const offset = Date.parse(at) - Date.now();
  const real = Date.now.bind(Date);
  Date.now = () => real() + offset;
  (window as { shifted?: boolean }).shifted = true;
}

const DAY = 86_400;
type Icon = ComponentType<{ className?: string }>;
type Standing = 'live' | 'scheduled' | 'target';
interface EipPage {
  slug: string;
  eip: string;
  name: string;
  icon: Icon;
  /** Short live number, and what it counts */
  value?: string;
  unit?: string;
  graph?: ReactNode;
  /** The graph, small enough to sit in a line */
  mini?: ReactNode;
  isExample?: boolean;
  isStarted?: boolean;
}
interface Stop {
  key: string;
  name: string;
  slug?: string;
  picture: ReactNode;
  text: string;
  at: number;
  standing: Standing;
  pages: EipPage[];
}

const whole = (value: number): string => Math.round(value).toLocaleString('en-US');

/** 90 days of a count, on its own scale, with both ends named */
function Spark({ points }: { points: { time: number; count: number }[] }): JSX.Element | null {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return null;
  const counts = points.map(point => point.count);
  const [low, high] = [Math.min(...counts), Math.max(...counts)];
  const x = (time: number): number => ((time - first.time) / (last.time - first.time)) * 100;
  const y = (count: number): number => 4 + (1 - (count - low) / (high - low || 1)) * 40;
  const line = points.map(({ time, count }) => `${x(time).toFixed(2)} ${y(count).toFixed(1)}`).join('L');
  return (
    <div>
      <svg aria-hidden viewBox="0 0 100 48" preserveAspectRatio="none" className="h-14 w-full overflow-visible">
        <path d={`M0 48L${line}L100 48Z`} className="fill-foreground-7" />
        <path
          d={`M${line}`}
          fill="none"
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
          className="stroke-foreground"
        />
      </svg>
      <div className="mt-1 flex justify-between text-xs/5 text-foreground-70 tabular-nums">
        <span>
          {formatDay(first.time)} {whole(first.count)}
        </span>
        <span>Today {whole(last.count)}</span>
      </div>
    </div>
  );
}

/** The same 90 days without words, for a line */
function MiniSpark({ points }: { points: { time: number; count: number }[] }): JSX.Element | null {
  const counts = points.map(point => point.count);
  if (counts.length < 2) return null;
  const [low, high] = [Math.min(...counts), Math.max(...counts)];
  const line = counts
    .map(
      (count, i) =>
        `${((i / (counts.length - 1)) * 100).toFixed(1)} ${(2 + (1 - (count - low) / (high - low || 1)) * 20).toFixed(1)}`
    )
    .join('L');
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 24"
      preserveAspectRatio="none"
      className="h-6 w-10 shrink-0 overflow-visible sm:w-16"
    >
      <path
        d={`M${line}`}
        fill="none"
        strokeWidth={1.75}
        vectorEffect="non-scaling-stroke"
        className="stroke-foreground-60"
      />
    </svg>
  );
}

function useStops(network: Network): { stops: Stop[]; past: NetworkChange[] } {
  const now = useNow(1000) / 1000;
  const { epoch } = useBeaconClock();
  const release = useMemo(() => getRequiredReleases(network)[0]!, [network]);
  const releaseAt = epochToTimestamp(release.epoch, network.genesis_time);
  const { summary } = useReleaseReadiness(release, releaseAt, 'all');
  const counts = summary.latest;
  const total = totalCount(counts);
  const shares = Object.fromEntries(
    Object.entries(counts).map(([state, count]) => [state, total > 0 ? count / total : 0])
  ) as StateCounts;
  const { data } = useQuery(
    fctValidatorCountByCredentialTypeDailyServiceListOptions({
      query: {
        credential_type_eq: '0x00',
        day_start_date_ne: '1970-01-01',
        order_by: 'day_start_date desc',
        page_size: 90,
      },
    })
  );
  const points = (data?.fct_validator_count_by_credential_type_daily ?? [])
    .map(row => ({ time: row.epoch_start_date_time ?? 0, count: row.validator_count ?? 0 }))
    .reverse();

  const changes = getNetworkChanges(network, epoch);
  const live = changes.filter(change => change.kind === 'fork').find(change => change.isLive);
  const isPaused = releaseAt <= now;
  const pause: EipPage = {
    slug: release.slug,
    eip: 'EIP-8560',
    name: release.displayName,
    icon: release.icon,
    isStarted: isPaused,
    ...(isPaused
      ? { value: 'On', unit: `since ${formatDay(releaseAt)}` }
      : {
          value: total > 0 ? `${Math.round(shares.updated * 100)}%` : undefined,
          unit: 'of stake looks updated',
          graph: <StakeBar shares={shares} stake="all" active={false} />,
        }),
  };
  const bls: EipPage = {
    slug: 'eip-8365',
    eip: 'EIP-8365',
    name: BLS_VALIDATORS_NAME,
    icon: NoSymbolIcon,
    value: points.length > 0 ? whole(points.at(-1)!.count) : undefined,
    unit: 'still on 0x00',
    graph: <Spark points={points} />,
    mini: <MiniSpark points={points} />,
  };
  const example = (eip: string, name: string, icon: Icon): EipPage => ({
    slug: eip.toLowerCase(),
    eip,
    name,
    icon,
    isExample: true,
  });
  const planned = (['gloas', 'heze', 'izar'] as const).map(name => plannedFork(network, name, now));
  const own = {
    gloas: {
      name: 'Glamsterdam',
      picture: FORK_METADATA.gloas.emoji,
      text: 'Block builders join the protocol.',
      pages: isMore ? [example('EIP-7732', 'Builders in the protocol', ArrowTrendingUpIcon)] : [],
    },
    heze: {
      name: 'Heze',
      picture: <KeyIcon className="size-1/2 text-foreground-70" />,
      text: 'Validators can register post-quantum keys.',
      pages: [bls, ...(isMore ? [example('EIP-8483', 'Post-quantum keys', KeyIcon)] : [])],
    },
    izar: {
      name: 'Izar',
      picture: <ShieldCheckIcon className="size-1/2 text-foreground-70" />,
      text: 'Validators switch to post-quantum signatures.',
      pages: isMore ? [example('EIP-8558', 'Post-quantum Orbit', ShieldCheckIcon)] : [],
    },
  };
  const stops: Stop[] = [
    ...(live?.kind === 'fork'
      ? [
          {
            key: live.fork.name,
            name: getUpgradeName(live.fork),
            slug: getForkSlug(live.fork),
            picture: live.fork.emoji,
            text: 'Up to 21 blobs per block.',
            at: live.at,
            standing: 'live' as const,
            pages: isPaused ? [pause] : [],
          },
        ]
      : []),
    ...(isPaused
      ? []
      : [
          {
            key: 'pause',
            name: pause.name,
            slug: pause.slug,
            picture: <release.icon className="size-1/2 text-foreground-70" />,
            text: 'Updated nodes reject attester slashings.',
            at: releaseAt,
            standing: 'scheduled' as const,
            pages: [pause],
          },
        ]),
    ...planned.flatMap(fork =>
      fork.at === undefined
        ? []
        : [{ key: fork.name, at: fork.at, standing: fork.standing as Standing, ...own[fork.name] }]
    ),
  ];
  return { stops, past: changes.filter(change => !change.isUpcoming).reverse() };
}

const LIFT = 'transition-colors hover:bg-foreground-5 focus-visible:outline-2 focus-visible:outline-foreground';

function Tag({ standing }: { standing: Standing }): JSX.Element {
  return (
    <span
      className={clsx(
        'rounded-xs px-1 text-2xs/4 outline -outline-offset-1',
        standing === 'live'
          ? 'bg-success-20 text-success outline-transparent'
          : standing === 'scheduled'
            ? 'bg-foreground-12 text-foreground outline-transparent'
            : 'text-foreground-70 outline-foreground-40 outline-dashed'
      )}
    >
      {standing === 'live' ? 'Live' : standing === 'scheduled' ? 'Scheduled' : 'Target'}
    </span>
  );
}

function Picture({ stop, size }: { stop: Stop; size: 'md' | 'lg' }): JSX.Element {
  return (
    <span
      aria-hidden
      className={clsx(
        'flex shrink-0 items-center justify-center rounded-sm border bg-surface',
        size === 'lg' ? 'size-12 text-3xl' : 'size-10 text-2xl',
        stop.standing === 'live' ? 'border-border' : 'border-dashed border-foreground-25'
      )}
    >
      {stop.picture}
    </span>
  );
}

const Name = ({ stop }: { stop: Stop }): JSX.Element =>
  stop.slug ? (
    <Link
      to="/ethereum/forks/$fork"
      params={{ fork: stop.slug }}
      className="font-semibold text-foreground hover:underline"
    >
      {stop.name}
    </Link>
  ) : (
    <span className="font-semibold text-foreground">{stop.name}</span>
  );

const dateOf = ({ at: time, standing }: Stop): string => `${standing === 'target' ? '~' : ''}${formatDay(time)}`;

function When({ stop, now }: { stop: Stop; now: number }): JSX.Element {
  const days = daysUntil(stop.at, now);
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-xs/5 text-foreground-70 tabular-nums">
      {stop.standing === 'live'
        ? `Since ${formatTimestamp(stop.at, { month: 'short', year: 'numeric' })}`
        : dateOf(stop)}
      <Tag standing={stop.standing} />
      {stop.standing !== 'live' && <span>{days === 1 ? '1 day' : `${days} days`}</span>}
    </p>
  );
}

/** An EIP's page as one line: what it is called, its number and the one figure worth knowing */
function EipRow({ page, hasBorder = true }: { page: EipPage; hasBorder?: boolean }): JSX.Element {
  return (
    <Link
      to="/ethereum/forks/$fork"
      params={{ fork: page.slug }}
      className={clsx(
        'flex items-center gap-3 rounded-xs px-3 py-2',
        hasBorder && 'outline -outline-offset-1',
        page.isExample ? 'outline-foreground-25 outline-dashed' : 'outline-border',
        LIFT
      )}
    >
      <page.icon aria-hidden className="size-4.5 shrink-0 text-foreground-70" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm/5 font-semibold text-foreground">{page.name}</span>
        <span className="block text-xs/4.5 text-foreground-70 tabular-nums">
          {page.eip}
          {page.isExample && ' (example)'}
          {page.value && (
            <>
              {' · '}
              <span className="font-semibold text-foreground">{page.value}</span> {page.unit}
            </>
          )}
        </span>
      </span>
      {page.mini}
      <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-foreground-60" />
    </Link>
  );
}

const Figure = ({ page }: { page: EipPage }): JSX.Element | null =>
  page.value ? (
    <p className="mt-2 text-xs/5 text-foreground-70">
      {page.eip} · <span className="font-semibold text-foreground tabular-nums">{page.value}</span> {page.unit}
    </p>
  ) : null;

/* ---- A: one road ---- */
function Road({ stops, now }: { stops: Stop[]; now: number }): JSX.Element {
  const next = stops.find(stop => stop.standing !== 'live');
  return (
    <Card>
      <div className="@container">
        <ol className="flex flex-col @[60rem]:grid @[60rem]:auto-cols-fr @[60rem]:grid-flow-col">
          {stops.map((stop, i) => {
            const isAgreed = stop.standing !== 'target';
            const isLast = i === stops.length - 1;
            return (
              <li
                key={stop.key}
                className="relative pb-6 pl-8 last:pb-0 @[60rem]:pt-7 @[60rem]:pr-6 @[60rem]:pb-0 @[60rem]:pl-0 @[60rem]:last:pr-0"
              >
                <span
                  aria-hidden
                  className={clsx(
                    'absolute top-3 bottom-0 left-1.25 border-l-2 border-foreground-25 @[60rem]:top-1.25 @[60rem]:right-0 @[60rem]:bottom-auto @[60rem]:left-0 @[60rem]:border-t-2 @[60rem]:border-l-0',
                    (stops[i + 1]?.standing ?? 'target') === 'target' && 'border-dashed',
                    isLast && 'hidden @[60rem]:right-1/2 @[60rem]:block'
                  )}
                />
                <span
                  aria-hidden
                  className={clsx(
                    'absolute top-1 left-0 size-3 rounded-full border-2 @[60rem]:top-0',
                    stop.standing === 'live' ? 'border-success bg-success' : 'border-foreground',
                    stop.standing !== 'live' && (isAgreed ? 'bg-foreground' : 'bg-surface')
                  )}
                />
                <div className="flex items-start gap-3">
                  <Picture stop={stop} size="lg" />
                  <div className="min-w-0">
                    <h3 className="text-lg/6 tracking-tight">
                      <Name stop={stop} />
                    </h3>
                    <When stop={stop} now={now} />
                  </div>
                </div>
                {stop === next ? (
                  <>
                    <Activation at={stop.at} className="mt-3" />
                    {stop.key === 'pause' && <Figure page={stop.pages[0]!} />}
                  </>
                ) : (
                  <p className="mt-2 text-sm/5 text-foreground-70">{stop.text}</p>
                )}
                {stop.pages.length > 0 && stop.key !== 'pause' && (
                  <div className="mt-3 flex flex-col gap-2">
                    {stop.pages.map(page => (
                      <EipRow key={page.slug} page={page} />
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </Card>
  );
}

/* ---- B: cards with a graph ---- */
function FigureCard({ when, page, countdown }: { when: ReactNode; page: EipPage; countdown?: ReactNode }): JSX.Element {
  return (
    <Card header={<div className="flex items-center justify-between gap-3">{when}</div>} className="flex flex-col">
      <div className="flex h-full flex-col gap-3">
        <Link to="/ethereum/forks/$fork" params={{ fork: page.slug }} className="group flex items-start gap-3">
          <span
            aria-hidden
            className="flex size-12 shrink-0 items-center justify-center rounded-sm border border-dashed border-foreground-25"
          >
            <page.icon className="size-6 text-foreground-70" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-lg/6 font-semibold tracking-tight text-foreground group-hover:underline">
              {page.name}
            </span>
            <span className="block text-xs/5 text-foreground-70">
              {page.eip}
              {page.isExample && ' (example)'}
            </span>
          </span>
          <ChevronRightIcon aria-hidden className="mt-1 size-4 shrink-0 text-foreground-60" />
        </Link>
        {countdown}
        {page.value && (
          <p className="text-sm/6 text-foreground-70">
            <span className="text-2xl/8 font-semibold tracking-tight text-foreground tabular-nums">{page.value}</span>{' '}
            {page.unit}
          </p>
        )}
        <div className="mt-auto">{page.graph}</div>
      </div>
    </Card>
  );
}

function ForkCard({
  stop,
  title,
  now,
  isNext,
}: {
  stop: Stop;
  title: string;
  now: number;
  isNext?: boolean;
}): JSX.Element {
  return (
    <Card
      header={
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm/6 font-semibold text-foreground">{title}</h2>
          <When stop={stop} now={now} />
        </div>
      }
    >
      <div className="flex items-start gap-3">
        <Picture stop={stop} size="lg" />
        <div className="min-w-0">
          <h3 className="text-lg/6 tracking-tight">
            <Name stop={stop} />
          </h3>
          <p className="text-sm/5 text-foreground-70">{stop.text}</p>
        </div>
      </div>
      {isNext && <Activation at={stop.at} className="mt-4" />}
      {stop.standing === 'live' && (
        <p className="mt-4 text-sm/6 text-foreground-70">
          <span className="text-3xl/9 font-semibold tracking-tight text-foreground tabular-nums">
            {formatLiveFor(now - stop.at)}
          </span>{' '}
          live
        </p>
      )}
      {stop.standing === 'live' &&
        stop.pages.map(page => (
          <div key={page.slug} className="mt-3">
            <EipRow page={page} />
          </div>
        ))}
    </Card>
  );
}

function Cards({ stops, now }: { stops: Stop[]; now: number }): JSX.Element {
  const next = stops.find(stop => stop.standing !== 'live');
  const live = stops.find(stop => stop.standing === 'live');
  const heading = (title: string, stop: Stop): JSX.Element => (
    <>
      <h2 className="text-sm/6 font-semibold text-foreground">{title}</h2>
      <When stop={stop} now={now} />
    </>
  );
  return (
    <div className="@container">
      <div className="grid gap-4 @[60rem]:grid-cols-3">
        {next &&
          (next.key === 'pause' ? (
            <FigureCard when={heading('Up next', next)} page={next.pages[0]!} countdown={<Activation at={next.at} />} />
          ) : (
            <ForkCard stop={next} title="Up next" now={now} isNext />
          ))}
        {stops
          .filter(stop => stop.standing !== 'live' && stop.key !== 'pause')
          .flatMap(stop =>
            stop.pages.map(page => <FigureCard key={page.slug} when={heading(`With ${stop.name}`, stop)} page={page} />)
          )}
        {live && <ForkCard stop={live} title="Live now" now={now} />}
      </div>
    </div>
  );
}

/* ---- Lists ---- */
function PastRow({ change }: { change: NetworkChange }): JSX.Element {
  const isFork = change.kind === 'fork';
  const [name, slug, text] =
    change.kind === 'fork'
      ? [getUpgradeName(change.fork), getForkSlug(change.fork), change.fork.description]
      : change.kind === 'blobs'
        ? [change.slug?.toUpperCase() ?? 'Blob limit', change.slug, `Up to ${change.maxBlobs} blobs per block.`]
        : [change.release.displayName, change.release.slug, change.release.description];
  const Glyph = change.kind === 'release' ? change.release.icon : ArrowTrendingUpIcon;
  return (
    <li className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
      <span
        aria-hidden
        className={clsx(
          'flex shrink-0 items-center justify-center rounded-sm border border-border',
          isFork ? 'size-10 text-2xl' : 'mx-1.5 size-7'
        )}
      >
        {isFork ? change.fork.emoji : <Glyph className="size-4 text-foreground-70" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-sm/5">
          {slug ? (
            <Link
              to="/ethereum/forks/$fork"
              params={{ fork: slug }}
              className="font-semibold text-foreground hover:underline"
            >
              {name}
            </Link>
          ) : (
            <span className="font-semibold text-foreground">{name}</span>
          )}
          {change.isLive && <Tag standing="live" />}
        </p>
        <p className="text-sm/5 text-foreground-70">{text}</p>
      </div>
      <div className="shrink-0 text-right text-xs/5 text-foreground-70 tabular-nums">
        <p className="text-sm/5 text-foreground">
          {formatTimestamp(change.at, { month: 'short', day: 'numeric', year: 'numeric' })}
        </p>
        <p>{change.liveFor > 0 ? formatLiveFor(change.liveFor) : `Epoch ${change.epoch}`}</p>
      </div>
    </li>
  );
}

function Strip({ past, stops }: { past: NetworkChange[]; stops: Stop[] }): JSX.Element {
  const forks = past.flatMap(change => (change.kind === 'fork' && change.liveFor > 0 ? [change] : [])).reverse();
  const total = forks.reduce((sum, { liveFor }) => sum + liveFor, 0);
  return (
    <ol className="flex gap-0.5">
      {forks.map(({ fork, at: time, liveFor, isLive }) => (
        <li key={fork.name} className="min-w-6 basis-0" style={{ flexGrow: liveFor / total }}>
          <Link
            to="/ethereum/forks/$fork"
            params={{ fork: getForkSlug(fork) }}
            className={clsx(
              'flex h-12 flex-col items-center justify-center rounded-xs xl:h-16',
              isLive ? 'bg-success-20 hover:bg-success-30' : 'bg-foreground-7 hover:bg-foreground-12'
            )}
          >
            <span className="text-xl/6">{fork.emoji}</span>
            <span className="text-xs/5 font-medium text-foreground max-xl:hidden">{getUpgradeName(fork)}</span>
          </Link>
          <div className="mt-1 text-xs/5 whitespace-nowrap text-foreground-70 tabular-nums max-sm:hidden">
            <span className="max-xl:hidden">{formatTimestamp(time, { month: 'short' })} </span>
            {formatTimestamp(time, { year: 'numeric' })}
          </div>
        </li>
      ))}
      {stops.length > 0 &&
        stops
          .filter(stop => stop.standing !== 'live' && stop.key !== 'pause')
          .map(stop => (
            <li key={stop.key} className="w-8 shrink-0 xl:w-28">
              <span className="flex h-12 flex-col items-center justify-center rounded-xs border border-dashed border-foreground-25 xl:h-16">
                <span className="flex size-6 items-center justify-center text-xl/6 [&_svg]:size-5">{stop.picture}</span>
                <span className="text-xs/5 font-medium text-foreground max-xl:hidden">{stop.name}</span>
              </span>
              <div className="mt-1 text-xs/5 whitespace-nowrap text-foreground-70 tabular-nums max-xl:hidden">
                {dateOf(stop)}
              </div>
            </li>
          ))}
    </ol>
  );
}

const Title = ({ children }: { children: string }): JSX.Element => (
  <h2 className="text-sm/6 font-semibold text-foreground">{children}</h2>
);

function ComingRow({ stop, now }: { stop: Stop; now: number }): JSX.Element {
  return (
    <li className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
      <Picture stop={stop} size="md" />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-sm/5">
          <Name stop={stop} />
          <Tag standing={stop.standing} />
        </p>
        <p className="text-sm/5 text-foreground-70">{stop.text}</p>
      </div>
      <div className="shrink-0 text-right text-xs/5 text-foreground-70 tabular-nums">
        <p className="text-sm/5 text-foreground">{dateOf(stop)}</p>
        <p>{daysUntil(stop.at, now)} days</p>
      </div>
    </li>
  );
}

function Past({ past, coming, now }: { past: NetworkChange[]; coming: Stop[]; now: number }): JSX.Element {
  const rows = [
    ...coming.map(stop => <ComingRow key={stop.key} stop={stop} now={now} />).reverse(),
    ...past.map(change => <PastRow key={`${change.kind}-${change.epoch}`} change={change} />),
  ];
  const half = Math.ceil(rows.length / 2);
  return (
    <Card header={<Title>Fork timeline</Title>}>
      <Strip past={past} stops={coming} />
      <div className="@container mt-5">
        <div className="grid gap-x-12 @[60rem]:grid-cols-2">
          {[rows.slice(0, half), rows.slice(half)].map((part, i) => (
            <ol
              key={i}
              className={clsx(
                'divide-y divide-border',
                i === 1 && '@max-[60rem]:mt-2.5 @max-[60rem]:border-t @max-[60rem]:border-border @max-[60rem]:pt-2.5'
              )}
            >
              {part}
            </ol>
          ))}
        </div>
      </div>
    </Card>
  );
}

/* ---- C: two lists under one strip ---- */
function Coming({ stops, now }: { stops: Stop[]; now: number }): JSX.Element {
  const coming = stops.filter(stop => stop.standing !== 'live');
  return (
    <Card header={<Title>Coming</Title>}>
      <ol className="divide-y divide-border">
        {coming.map((stop, i) => (
          <li key={stop.key} className="py-4 first:pt-0 last:pb-0">
            <div className="flex items-start gap-3">
              <Picture stop={stop} size="md" />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 text-sm/5">
                  <Name stop={stop} />
                  <Tag standing={stop.standing} />
                </p>
                <p className="text-sm/5 text-foreground-70">{stop.text}</p>
              </div>
              {i > 0 && (
                <div className="shrink-0 text-right text-xs/5 text-foreground-70 tabular-nums">
                  <p className="text-sm/5 text-foreground">{dateOf(stop)}</p>
                  <p>{daysUntil(stop.at, now)} days</p>
                </div>
              )}
            </div>
            {i === 0 && (
              <div className="mt-2 flex flex-wrap items-end gap-x-10 pl-13">
                <Activation at={stop.at} />
                {stop.key === 'pause' && <Figure page={stop.pages[0]!} />}
              </div>
            )}
            {stop.pages.length > 0 && stop.key !== 'pause' && (
              <div className="mt-2.5 flex flex-col gap-2 pl-13">
                {stop.pages.map(page => (
                  <EipRow key={page.slug} page={page} />
                ))}
              </div>
            )}
          </li>
        ))}
      </ol>
    </Card>
  );
}

function TwoLists({ stops, past, now }: { stops: Stop[]; past: NetworkChange[]; now: number }): JSX.Element {
  return (
    <div className="@container flex flex-col gap-4">
      <Card>
        <Strip past={past} stops={stops} />
      </Card>
      <div className="grid items-start gap-4 @[60rem]:grid-cols-2">
        <Coming stops={stops} now={now} />
        <Card header={<Title>Live and past</Title>}>
          <ol className="divide-y divide-border">
            {past.map(change => (
              <PastRow key={`${change.kind}-${change.epoch}`} change={change} />
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}

function Options({ network }: { network: Network }): JSX.Element {
  const now = useNow(1000) / 1000;
  const { stops, past } = useStops(network);
  if (option === 'c') return <TwoLists stops={stops} past={past} now={now} />;
  return (
    <div className="flex flex-col gap-4">
      {option === 'a' ? <Road stops={stops} now={now} /> : <Cards stops={stops} now={now} />}
      <Past
        past={past}
        coming={option === 'b' ? stops.filter(stop => stop.standing !== 'live' && stop.key !== 'pause') : []}
        now={now}
      />
    </div>
  );
}

export function OptionsPage(): JSX.Element {
  const { currentNetwork } = useNetwork();
  void DAY;
  return (
    <Container>
      <Header title="Forks" description="Consensus layer upgrades, past and upcoming" />
      {currentNetwork && <Options network={currentNetwork} />}
    </Container>
  );
}
