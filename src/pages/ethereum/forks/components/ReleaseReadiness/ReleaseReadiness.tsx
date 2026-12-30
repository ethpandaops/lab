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
import { BLOCK_WINDOW_HOURS, totalCount } from '@/pages/ethereum/forks/utils/required-releases';
import { formatClientName } from '@/utils/graffiti';
import { Hint } from '@/components/Overlays/Hint';
import { formatShare } from '@/utils/number';
import { ClientStake, VersionLink } from './ClientStake';
import { formatDay } from './format';
import { Headline } from './Headline';
import { ShareChart } from './ShareChart';
import { StakeSwitch } from './StakeSwitch';
import type { ReleaseReadinessProps } from './ReleaseReadiness.types';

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

/** What can't be told, and what the nodes number takes for granted */
function CountHint({ conditional, nodesDay }: { conditional: string[]; nodesDay?: string }): JSX.Element {
  return (
    <Hint about="these numbers" tone="neutral">
      Can&apos;t tell: no known version, a client not listed below, or a version that may not apply the change
      {conditional.length > 0 && `, such as ${conditional.join(' or ')}`}. Some of this stake may have updated.
      {nodesDay && ` By nodes: those seen on ${nodesDay}, weighted by each client's blocks.`}
    </Hint>
  );
}

/**
 * A required consensus client release: how much stake runs it against the half it needs, the time left, what it
 * changes, who has to update and to what, and where the updated share is heading. Shares count proposed blocks, of all
 * stake or of the part that can be told.
 */
export function ReleaseReadiness({ release, activatesAt, stake, onStakeChange }: ReleaseReadinessProps): JSX.Element {
  const active = useNow(60_000) / 1000 >= activatesAt;
  const { summary, gained, nodes, unknownShare, peak, forecast, isComplete, isLoading, error, retry } =
    useReleaseReadiness(release, activatesAt, stake);
  const first = release.projection?.first;
  const was = first?.[stake];
  const finish = (forecast?.points.at(-1)?.middle ?? 0) / (stake === 'known' ? 1 - (forecast?.unknownShare ?? 0) : 1);
  // Before activation the first projection says something only once the current one has moved away from it
  const moved = was && Math.abs(finish * 100 - was.middle) >= 3;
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
  // Nodes and blocks can't tell different clients, so only their shares of all stake compare
  const byNodes = stake === 'all' ? nodes : undefined;
  const nodesDay = byNodes && formatDay(Date.parse(byNodes.day) / 1000);
  const hint = <CountHint conditional={conditional} nodesDay={nodesDay} />;
  const counted = active
    ? `${BLOCK_WINDOW_HOURS} hours of blocks before activation`
    : `Last ${BLOCK_WINDOW_HOURS} hours of blocks`;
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
              <StakeSwitch stake={stake} onChange={onStakeChange} />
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
                  <Headline
                    shares={shares}
                    stake={stake}
                    active={active}
                    gained={gained}
                    byNodes={byNodes?.updated}
                    hint={hint}
                  />
                  <p className="flex items-center gap-1.5 text-xs/5 text-foreground-70">
                    {counted}.{' '}
                    {stake === 'known'
                      ? `Leaves out ${formatShare(unknownShare, 0)} we can't tell.`
                      : 'Real share likely higher.'}
                    {stake === 'known' && hint}
                  </p>
                </>
              ) : (
                !error && <p className="text-sm/6 text-foreground-70">No blocks in this window.</p>
              )}
            </div>
            {isLoading && <LoadingContainer className="h-72 rounded-sm" />}
            {hasData && (
              <div className="min-w-0">
                <ShareChart
                  summary={summary}
                  forecast={active ? undefined : forecast}
                  stake={stake}
                  peak={peak}
                  activatesAt={activatesAt}
                  isToday={!active}
                />
                {first && was && (forecast || active) && (
                  <p className="mt-1 text-xs/5 text-foreground-70">
                    {!active &&
                      (stake === 'known'
                        ? 'From past releases, if the rest keep pace. A late rush would beat this.'
                        : `From past releases. A late rush, or the ${formatShare(unknownShare, 0)} we can't tell, may add more.`)}{' '}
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
        header={<h2 className="text-sm/6 font-semibold text-foreground">Who needs to update</h2>}
        footer={
          <div className="flex flex-wrap gap-x-5 text-xs/5 text-foreground-70">
            {unseen.map(
              ({ client, minVersion }) =>
                client &&
                minVersion && (
                  <span key={client} className="whitespace-nowrap">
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
          <ClientStake clients={listed} showStake={hasData} stake={stake} />
        </div>
      </Card>
    </>
  );
}
