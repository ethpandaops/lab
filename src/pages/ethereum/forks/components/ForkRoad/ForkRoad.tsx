import type { CSSProperties, JSX, ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import clsx from 'clsx';
import { ChevronRightIcon } from '@heroicons/react/16/solid';
import { Epoch } from '@/components/Ethereum/Epoch';
import { Slot } from '@/components/Ethereum/Slot';
import { Card } from '@/components/Layout/Card';
import { ChangeIcon, ChangeText } from '@/pages/ethereum/forks/components/ChangeName';
import {
  Activation,
  OutsideLink,
  QUIET_LINK_CLASS_NAME,
  StandingTag,
} from '@/pages/ethereum/forks/components/ForkShared';
import type { NetworkChange, RoadStop } from '@/pages/ethereum/forks/utils/fork-timeline';
import { formatDay } from '@/pages/ethereum/forks/utils/format-day';
import { daysUntil } from '@/pages/ethereum/forks/utils/planned-forks';
import { SLOTS_PER_EPOCH } from '@/utils/beacon';
import { formatTimestamp } from '@/utils/time';
import { EipLink, ReleaseCard } from './EipLink';

/** Widths of a stop against the others, by what it holds, and the most one part takes, in rem */
const WIDE = 4;
const LIVE = 3;
const LATER = 2.7;
const PART_REM = 8.5;

const inDays = (days: number): string => (days === 0 ? 'today' : days === 1 ? '1 day' : `${days} days`);

/** The name, with an arrow when it opens a page. A required release opens from the card under it */
function StopName({ change: { name, slug, release } }: { change: NetworkChange }): JSX.Element {
  return (
    <h2 className="text-lg/6 tracking-tight">
      {slug && !release ? (
        <Link
          to="/ethereum/forks/$fork"
          params={{ fork: slug }}
          className="inline-flex items-center font-semibold text-foreground hover:underline"
        >
          {name}
          <ChevronRightIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-foreground-60" />
        </Link>
      ) : (
        <span className="font-semibold text-foreground">{name}</span>
      )}
    </h2>
  );
}

/** When a stop is, as far as anyone knows. The next one's countdown says it instead */
function When({
  change: { standing, at },
  now,
  isCounted,
}: {
  change: NetworkChange;
  now: number;
  isCounted: boolean;
}): JSX.Element {
  return (
    <p className="flex min-h-5 flex-wrap items-center gap-x-2 text-xs/5 text-foreground-70 tabular-nums">
      {isCounted ? (
        'Up next'
      ) : standing === 'live' ? (
        <>
          <StandingTag standing="live" />
          {at !== undefined && `since ${formatTimestamp(at, { month: 'short', year: 'numeric' })}`}
        </>
      ) : at === undefined ? (
        <StandingTag standing="undated" />
      ) : standing === 'target' ? (
        <>
          ~{formatDay(at)}
          <StandingTag standing="target" />
          <span>{inDays(daysUntil(at, now))}</span>
        </>
      ) : (
        `${formatDay(at)} · ${inDays(daysUntil(at, now))}`
      )}
    </p>
  );
}

function Facts({ facts }: { facts: ReadonlyArray<{ label: string; value: ReactNode }> }): JSX.Element {
  return (
    <dl className="flex flex-wrap gap-x-4 gap-y-2 text-sm/5">
      {facts.map(({ label, value }) => (
        <div key={label}>
          <dt className="text-xs/5 text-foreground-70">{label}</dt>
          <dd className="text-foreground tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function LiveLinks({ change: { name, consensusName } }: { change: NetworkChange }): JSX.Element {
  return (
    <ul className="flex flex-wrap gap-x-3.5">
      <li>
        <Link to="/ethereum/live" className={QUIET_LINK_CLASS_NAME}>
          Live view
        </Link>
      </li>
      <li>
        <OutsideLink
          href={consensusName ? `https://forkcast.org/upgrade/${name.toLowerCase()}` : 'https://forkcast.org'}
        >
          Forkcast
        </OutsideLink>
      </li>
      <li>
        <OutsideLink href="https://ethereum.org/en/roadmap/">Roadmap</OutsideLink>
      </li>
    </ul>
  );
}

/**
 * The way from a stop to the one after it, dashed up to a date that isn't agreed. Green fills the part of the wait that
 * has passed, once when the page opens.
 */
function Way({ passed, isAgreed }: { passed: number; isAgreed: boolean }): JSX.Element {
  const lineClassName = 'border-l-2 @4xl:border-t-2 @4xl:border-l-0';
  return (
    <span
      aria-hidden
      className="absolute top-14 bottom-2 left-5.75 flex flex-col @4xl:top-5.75 @4xl:right-2 @4xl:bottom-auto @4xl:left-14 @4xl:flex-row"
    >
      <span className={clsx(lineClassName, 'absolute inset-0 border-foreground-25', !isAgreed && 'border-dashed')} />
      <span
        className={clsx(
          lineClassName,
          'relative basis-0 origin-top-left border-success transition-transform duration-700 ease-out motion-reduce:transition-none starting:scale-y-0 @4xl:starting:scale-x-0 @4xl:starting:scale-y-100'
        )}
        style={{ flexGrow: passed }}
      />
      <span style={{ flexGrow: 1 - passed }} />
    </span>
  );
}

/** One stop. Each part of it is a row of the road, kept when empty so that the parts of all stops line up */
function Stop({
  stop: { change, eips },
  after,
  isNext,
  now,
}: {
  stop: RoadStop;
  /** The stop after it */
  after: NetworkChange | undefined;
  /** Whether it is the first still to come */
  isNext: boolean;
  now: number;
}): JSX.Element {
  const { standing, at, epoch, executionName, summary, release } = change;
  const isLive = standing === 'live';
  // A fork confirmed without a time has no second to count to
  const isCounted = isNext && standing === 'scheduled' && epoch !== undefined;
  const slot = epoch !== undefined && { label: 'Slot', value: <Slot slot={epoch * SLOTS_PER_EPOCH} /> };
  const isAfterAgreed = after?.standing === 'scheduled';
  const passed = isLive && isAfterAgreed && at !== undefined && after.at ? (now - at) / (after.at - at) : 0;
  const rowClassName = 'min-w-0 empty:hidden @4xl:empty:block';
  return (
    <li className="relative flex flex-col gap-3 pb-8 pl-15 last:pb-0 @4xl:row-span-5 @4xl:grid @4xl:grid-rows-subgrid @4xl:pr-5 @4xl:pb-0 @4xl:pl-0 @4xl:last:pr-0">
      {after && <Way passed={passed} isAgreed={isAfterAgreed} />}
      <div className="absolute top-0 left-0 @4xl:static">
        <ChangeIcon change={change} size="lg" />
      </div>
      <div className={rowClassName}>
        <StopName change={change} />
        <When change={change} now={now} isCounted={isCounted} />
      </div>
      <div className={rowClassName}>
        {isLive ? <LiveLinks change={change} /> : summary && <ChangeText text={summary} />}
      </div>
      <div className={clsx(rowClassName, 'flex flex-col items-start gap-2')}>
        {isCounted && at !== undefined && <Activation at={at} className="max-w-full" />}
        {isLive && (slot || executionName) && (
          <Facts
            facts={[
              ...(slot ? [slot] : []),
              ...(executionName
                ? [{ label: 'Execution', value: <span className="capitalize">{executionName}</span> }]
                : []),
            ]}
          />
        )}
        {!isLive && epoch !== undefined && slot && (
          <Facts facts={[{ label: 'Epoch', value: <Epoch epoch={epoch} /> }, slot]} />
        )}
      </div>
      <div className={clsx(rowClassName, 'flex flex-col gap-2')}>
        {release && <ReleaseCard release={release} now={now} />}
        {eips.map(page => (
          <EipLink key={page.kind === 'release' ? page.change.id : page.kind} page={page} now={now} />
        ))}
      </div>
    </li>
  );
}

/**
 * The live fork and everything planned after it on one line, with each EIP's page under its fork. It runs down the page
 * where there is no room across it.
 */
export function ForkRoad({
  stops,
  now,
}: {
  stops: readonly RoadStop[];
  /** Unix seconds */
  now: number;
}): JSX.Element {
  const next = stops.find(({ change }) => change.standing !== 'live');
  const widths = stops.map(stop =>
    stop === next || stop.eips.length > 0 ? WIDE : stop.change.standing === 'live' ? LIVE : LATER
  );
  const columns = {
    '--road-columns': widths.map(width => `minmax(0, ${width}fr)`).join(' '),
    '--road-width': `${widths.reduce((sum, width) => sum + width, 0) * PART_REM}rem`,
  } as CSSProperties;
  return (
    <Card>
      <div className="@container">
        <ol
          aria-label="Live and planned forks"
          className="flex flex-col @4xl:road-columns @4xl:gap-y-3"
          style={columns}
        >
          {stops.map((stop, i) => (
            <Stop key={stop.change.id} stop={stop} after={stops[i + 1]?.change} isNext={stop === next} now={now} />
          ))}
        </ol>
      </div>
    </Card>
  );
}
