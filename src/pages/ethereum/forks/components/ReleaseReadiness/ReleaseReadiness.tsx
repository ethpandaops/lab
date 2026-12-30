import { useRef, type JSX } from 'react';
import clsx from 'clsx';
import { Timestamp } from '@/components/DataDisplay/Timestamp';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { useNow } from '@/hooks/useNow';
import { ForkStatusBadge } from '@/pages/ethereum/forks/components/ForkShared';
import { secondsToCountdown } from '@/pages/ethereum/forks/components/ForkShared/countdown';
import { ReleaseFacts } from '@/pages/ethereum/forks/components/ReleaseFacts';
import { useReleaseReadiness } from '@/pages/ethereum/forks/hooks/useReleaseReadiness';
import { BLOCK_WINDOW_HOURS, totalCount } from '@/pages/ethereum/forks/utils/required-releases';
import { formatClientName } from '@/utils/graffiti';
import { Hint } from '@/components/Overlays/Hint';
import { formatShare } from '@/utils/number';
import { ClientStake, VersionLink } from './ClientStake';
import { formatDay } from './format';
import { StakeBar } from './StakeBar';
import { UpdatedTrend } from './UpdatedTrend';
import { UpdateForecast } from './UpdateForecast';
import type { ReadinessView, ReleaseReadinessProps } from './ReleaseReadiness.types';

const VIEWS: ReadonlyArray<{ value: ReadinessView; label: string }> = [
  { value: 'blocks', label: 'By blocks' },
  { value: 'nodes', label: 'By nodes' },
];

/** Clients that don't tell peers their version, for security: Nimbus always, Lodestar on Mainnet since v2.0.0 */
const HIDES_VERSION_FROM_PEERS: ReadonlySet<string> = new Set(['nimbus', 'lodestar']);

/** Time left, ticking every second, over the activation time; after activation, that time alone */
function Activation({ at }: { at: number }): JSX.Element {
  const left = at - Math.floor(useNow() / 1000);
  const { days, hours, minutes, seconds } = secondsToCountdown(Math.max(0, left));
  const cells: Array<[number, string]> = [
    [days, 'd'],
    [hours, 'h'],
    [minutes, 'm'],
    [seconds, 's'],
  ];
  return (
    <div className="shrink-0 md:text-right">
      {left > 0 && (
        <div className="flex gap-2.5 text-2xl/8 font-semibold tracking-tight text-foreground tabular-nums md:justify-end">
          {cells.map(([value, unit]) => (
            <span key={unit}>
              {unit === 'd' ? value : String(value).padStart(2, '0')}
              <span className="ml-0.5 text-sm font-medium text-foreground-70">{unit}</span>
            </span>
          ))}
        </div>
      )}
      <div className="text-xs/5 text-foreground-70">
        {left > 0 ? 'Starts' : 'Started'} <Timestamp timestamp={at} format="short" className="text-foreground-70" />
      </div>
    </div>
  );
}

/** What a view counts, in a line. The rest is in `CountHint` */
function ViewNote({ view, active, day }: { view: ReadinessView; active: boolean; day: string }): JSX.Element {
  return (
    <p className="text-xs/5 text-foreground-70">
      {view === 'blocks'
        ? `${active ? `Blocks in the ${BLOCK_WINDOW_HOURS} hours before activation` : `Last ${BLOCK_WINDOW_HOURS} hours of blocks`}. Real share likely higher.`
        : `Nodes seen on ${day}, weighted by each client's blocks.`}
    </p>
  );
}

/** What can't be told, and what a view takes for granted */
function CountHint({
  view,
  unnamedShare,
  conditional,
}: {
  view: ReadinessView;
  unnamedShare: number;
  /** Versions that may not apply the change */
  conditional: string[];
}): JSX.Element {
  return (
    <Hint about="what can't be told" tone="neutral">
      {view === 'blocks' ? (
        <>
          No known version, a client not listed below, or a version that may not apply the change
          {conditional.length > 0 && `, such as ${conditional.join(' or ')}`}. Some of this stake may have updated.
        </>
      ) : (
        <>
          Version hidden or not known, or a client not listed below. Only nodes that hold enough data to run validators
          count. The {formatShare(unnamedShare, 0)} of blocks that name no client are assumed to split like the rest.
        </>
      )}
    </Hint>
  );
}

/**
 * A required consensus client release: how much stake runs it against the half it needs, the time left, what it
 * changes, who has to update and to what, and the updated share over time. Shares count proposed blocks or, on the
 * other view, nodes seen; the two are separate estimates.
 */
export function ReleaseReadiness({ release, activatesAt, view, onViewChange }: ReleaseReadinessProps): JSX.Element {
  const active = useNow(60_000) / 1000 >= activatesAt;
  const { summary, gained, unnamedShare, forecast, isComplete, isLoading, error, retry } = useReleaseReadiness(
    release,
    activatesAt,
    view
  );
  const first = release.projection?.first;
  const playedRef = useRef(false);
  const projected = view === 'blocks' && !active ? forecast : undefined;
  const total = totalCount(summary.latest);
  const hasData = isComplete && total > 0;
  const shares = {
    updated: summary.latest.updated / total,
    unknown: summary.latest.unknown / total,
    old: summary.latest.old / total,
  };
  const conditional = Object.entries(release.conditionalVersions ?? {}).flatMap(([client, versions]) =>
    versions.map(version => `${formatClientName(client)} ${version}`)
  );
  const pending = (release.pendingClients ?? []).map(formatClientName);
  // A client with a release but no stake has nothing to draw, so the footer names it instead
  const unseen = hasData ? summary.clients.filter(({ counts }) => totalCount(counts) === 0) : [];
  const listed = summary.clients.filter(row => (hasData ? !unseen.includes(row) : row.client));
  const movedPoints = Math.abs((gained ?? 0) * 100).toFixed(1);

  return (
    <>
      <Card>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col justify-between gap-x-6 gap-y-2 md:flex-row">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3">
                <h1 className="text-xl/8 font-semibold tracking-tight text-foreground sm:text-2xl/8">
                  {release.displayName}
                </h1>
                {active && <ForkStatusBadge isActive isCurrent={false} />}
              </div>
              <p className="text-sm/5 text-foreground-70">{release.goal}</p>
            </div>
            <Activation at={activatesAt} />
          </div>

          <div
            className={clsx(
              'grid gap-x-8 gap-y-4 border-t border-border pt-4',
              !active && (forecast || (isLoading && first)) ? 'lg:grid-cols-2' : 'lg:grid-cols-share-trend'
            )}
          >
            <div className={clsx('flex min-w-0 flex-col items-start gap-3', !hasData && !isLoading && 'lg:col-span-2')}>
              <SegmentedControl
                options={VIEWS}
                value={view}
                onChange={onViewChange}
                ariaLabel="What to count"
                tone="neutral"
              />
              {error && (
                <Alert
                  variant="error"
                  title={hasData ? "Couldn't refresh client versions" : "Couldn't load client versions"}
                  description={hasData && 'These are the last numbers that loaded.'}
                  actions={[{ label: 'Try again', onClick: retry }]}
                  className="w-full"
                />
              )}
              {isLoading ? (
                <>
                  <LoadingContainer className="h-12 w-64 rounded-sm" />
                  <LoadingContainer className="h-24 w-full rounded-sm" />
                  <LoadingContainer className="h-10 w-full rounded-sm" />
                </>
              ) : hasData ? (
                <>
                  <div className="flex items-baseline gap-x-3">
                    <span className="text-5xl font-semibold tracking-tight text-success tabular-nums">
                      {formatShare(shares.updated)}
                    </span>
                    <span className="text-base/5 text-foreground sm:text-lg/6">
                      of stake {active ? 'looked' : 'looks'} updated
                      {projected && gained !== undefined && movedPoints !== '0.0' && (
                        <span className="block text-xs/5 text-foreground-70 tabular-nums">
                          {gained > 0 ? '+' : '−'}
                          {movedPoints} points in a day
                        </span>
                      )}
                    </span>
                  </div>
                  <StakeBar
                    shares={shares}
                    active={active}
                    hint={<CountHint view={view} unnamedShare={unnamedShare} conditional={conditional} />}
                  />
                  <ViewNote view={view} active={active} day={formatDay(summary.trend.at(-1)?.time ?? 0)} />
                </>
              ) : (
                !error && (
                  <p className="text-sm/6 text-foreground-70">
                    {view === 'nodes' ? 'No nodes counted yet.' : 'No blocks in this window.'}
                  </p>
                )
              )}
            </div>
            {isLoading && <LoadingContainer className="h-65 rounded-sm" />}
            {hasData && projected && first && (
              <div className="min-w-0">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 text-xs/5">
                  <h2 className="font-semibold text-foreground">Where it&apos;s heading</h2>
                  <span className="flex items-center gap-1.5 text-foreground-70">
                    <span aria-hidden className="h-2.5 w-4 rounded-2xs bg-success-20" />
                    Likely range
                  </span>
                </div>
                <UpdateForecast
                  summary={summary}
                  forecast={projected}
                  first={first.middle}
                  activatesAt={activatesAt}
                  playedRef={playedRef}
                />
                <p className="mt-1.5 text-xs/5 text-foreground-70">
                  From past releases. {formatDay(Date.parse(first.on) / 1000)} estimate: {first.middle}%. The{' '}
                  {formatShare(shares.unknown, 0)} we can&apos;t tell may add more.
                </p>
              </div>
            )}
            {hasData && !projected && (
              <div className="min-w-0">
                <div className="flex items-baseline justify-between gap-3 text-xs/5">
                  <h2 className="font-semibold text-foreground">Updated over time</h2>
                  {active && first && view === 'blocks' && (
                    <span className="text-foreground-70 tabular-nums">
                      {formatDay(Date.parse(first.on) / 1000)} estimate: {first.middle}% ({first.low}% to {first.high}%)
                    </span>
                  )}
                  {!active && gained !== undefined && movedPoints !== '0.0' && (
                    <span className="text-foreground-70 tabular-nums">
                      {gained > 0 ? '+' : '−'}
                      {movedPoints} points in a day
                    </span>
                  )}
                </div>
                {view === 'blocks' && (
                  <div className="flex gap-4 text-xs/5 text-foreground-70">
                    <span className="flex items-center gap-1.5">
                      <span aria-hidden className="h-0.5 w-4 rounded-full bg-success" />
                      Last {BLOCK_WINDOW_HOURS} hours
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span aria-hidden className="size-1.5 rounded-full bg-success-40" />
                      One hour
                    </span>
                  </div>
                )}
                <UpdatedTrend summary={summary} activatesAt={activatesAt} view={view} />
              </div>
            )}
          </div>
        </div>
      </Card>

      <ReleaseFacts facts={release.facts} links={release.links} />

      <Card
        title="Who needs to update"
        footer={
          <div className="flex flex-wrap gap-x-5 text-xs/5 text-foreground-70">
            {unseen.map(
              ({ client, minVersion }) =>
                client &&
                minVersion && (
                  <span key={client}>
                    {formatClientName(client)} needs <VersionLink client={client} version={minVersion} />
                  </span>
                )
            )}
            <span>
              {['Latest versions', ...pending].join(', ')}: see{' '}
              <a
                href={release.versionList.href}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-foreground underline decoration-foreground-25 underline-offset-4 hover:decoration-foreground"
              >
                {release.versionList.label}
              </a>
            </span>
            {release.roleNote && <span>{release.roleNote}</span>}
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <ul className="grid gap-x-6 gap-y-2 text-sm/5 md:grid-cols-3">
            {release.roles.map(({ who, todo }) => (
              <li key={who}>
                <div className="font-semibold text-foreground">{who}</div>
                <div className="text-foreground-70">{todo}</div>
              </li>
            ))}
          </ul>
          <ClientStake
            clients={listed}
            showStake={hasData}
            otherLabel={view === 'nodes' ? 'Other' : 'Other or unknown'}
            versionHiddenBy={view === 'nodes' ? HIDES_VERSION_FROM_PEERS : undefined}
          />
        </div>
      </Card>
    </>
  );
}
