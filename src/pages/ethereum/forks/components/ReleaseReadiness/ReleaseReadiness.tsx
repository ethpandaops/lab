import type { JSX } from 'react';
import clsx from 'clsx';
import { Timestamp } from '@/components/DataDisplay/Timestamp';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { useNow } from '@/hooks/useNow';
import { ForkStatusBadge } from '@/pages/ethereum/forks/components/ForkShared';
import { secondsToCountdown } from '@/pages/ethereum/forks/components/ForkShared/countdown';
import { ReleaseFacts } from '@/pages/ethereum/forks/components/ReleaseFacts';
import { useReleaseReadiness } from '@/pages/ethereum/forks/hooks/useReleaseReadiness';
import { BLOCK_WINDOW_HOURS, totalCount, type StakeCounted } from '@/pages/ethereum/forks/utils/required-releases';
import { formatClientName } from '@/utils/graffiti';
import { Hint } from '@/components/Overlays/Hint';
import { formatShare } from '@/utils/number';
import { ClientStake, VersionLink } from './ClientStake';
import { formatDay } from './format';
import { Headline } from './Headline';
import { ShareChart } from './ShareChart';
import { STAKES, VIEWS } from './viewOptions';
import { ViewSwitch } from './ViewSwitch';
import type { ReadinessView, ReleaseReadinessProps } from './ReleaseReadiness.types';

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

/** What the shares count, in a line. The rest is in `CountHint` */
function ViewNote({
  view,
  stake,
  active,
  day,
  unknownShare,
  hint,
}: {
  view: ReadinessView;
  stake: StakeCounted;
  active: boolean;
  day: string;
  unknownShare: number;
  hint: JSX.Element;
}): JSX.Element {
  const blocks = active
    ? `${BLOCK_WINDOW_HOURS} hours of blocks before activation`
    : `Last ${BLOCK_WINDOW_HOURS} hours of blocks`;
  return (
    <p className="flex items-center gap-1.5 text-xs/5 text-foreground-70">
      {view === 'blocks' ? blocks : `Nodes seen on ${day}`}.
      {stake === 'known' && ` Leaves out ${formatShare(unknownShare, 0)} we can't tell.`}
      {stake === 'all' && view === 'blocks' && ' Real share likely higher.'}
      {stake === 'known' && hint}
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
 * other view, nodes seen; the two are separate estimates. They are of all stake, or of the part that can be told.
 */
export function ReleaseReadiness({ release, activatesAt, view, stake, onChange }: ReleaseReadinessProps): JSX.Element {
  const active = useNow(60_000) / 1000 >= activatesAt;
  const { summary, gained, unnamedShare, unknownShare, peak, forecast, isComplete, isLoading, error, retry } =
    useReleaseReadiness(release, activatesAt, view, stake);
  const first = release.projection?.first;
  const was = first?.[stake];
  const finish = (forecast?.points.at(-1)?.middle ?? 0) / (stake === 'known' ? 1 - (forecast?.unknownShare ?? 0) : 1);
  // Before activation the first projection says something only once the current one has moved away from it
  const moved = was && Math.abs(finish * 100 - was.middle) >= 3;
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
  const hint = <CountHint view={view} unnamedShare={unnamedShare} conditional={conditional} />;
  const pending = (release.pendingClients ?? []).map(formatClientName);
  // A client with a release but no stake has nothing to draw, so the footer names it instead
  const unseen = hasData ? summary.clients.filter(({ counts }) => totalCount(counts) === 0) : [];
  const listed = summary.clients.filter(row => (hasData ? !unseen.includes(row) : row.client));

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

          <div className="grid gap-x-8 gap-y-4 border-t border-border pt-4 lg:grid-cols-2">
            <div className={clsx('flex min-w-0 flex-col items-start gap-3', !hasData && !isLoading && 'lg:col-span-2')}>
              <div className="flex flex-wrap gap-2">
                <ViewSwitch
                  options={VIEWS}
                  value={view}
                  onChange={next => onChange(next, stake)}
                  label="Count stake by"
                />
                <ViewSwitch options={STAKES} value={stake} onChange={next => onChange(view, next)} label="Shares of" />
              </div>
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
                  <Headline shares={shares} stake={stake} active={active} gained={gained} hint={hint} />
                  <ViewNote
                    view={view}
                    hint={hint}
                    stake={stake}
                    active={active}
                    day={formatDay(summary.trend.at(-1)?.time ?? 0)}
                    unknownShare={unknownShare}
                  />
                </>
              ) : (
                !error && (
                  <p className="text-sm/6 text-foreground-70">
                    {view === 'nodes' ? 'No nodes counted yet.' : 'No blocks in this window.'}
                  </p>
                )
              )}
            </div>
            {isLoading && <LoadingContainer className="h-72 rounded-sm" />}
            {hasData && (
              <div className="min-w-0">
                <ShareChart
                  summary={summary}
                  forecast={active ? undefined : forecast}
                  showForecast={projected !== undefined}
                  stake={stake}
                  peak={peak}
                  activatesAt={activatesAt}
                  isToday={!active && view === 'blocks'}
                />
                {first && was && (forecast || active) && (
                  <p className={clsx('mt-1 text-xs/5 text-foreground-70', view === 'nodes' && 'invisible')}>
                    {!active &&
                      (stake === 'known'
                        ? 'From past releases, if the rest keep pace.'
                        : `From past releases. The ${formatShare(unknownShare, 0)} we can't tell may add more.`)}{' '}
                    {(active || moved) &&
                      `${formatDay(Date.parse(first.on) / 1000)} estimate: ${was.middle}% (${was.low}% to ${was.high}%).`}
                  </p>
                )}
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
            stake={stake}
            otherLabel={view === 'nodes' ? 'Other' : 'Other or unknown'}
            versionHiddenBy={view === 'nodes' ? HIDES_VERSION_FROM_PEERS : undefined}
          />
        </div>
      </Card>
    </>
  );
}
