import type { JSX } from 'react';
import clsx from 'clsx';
import { ArrowPathIcon, CheckCircleIcon } from '@heroicons/react/20/solid';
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
import { totalCount, type RequiredRelease, type StateCounts } from '@/pages/ethereum/forks/utils/required-releases';
import { formatClientName } from '@/utils/graffiti';
import { formatShare } from '@/utils/number';
import { ClientStake } from './ClientStake';
import { formatDay } from './format';
import { StakeBar } from './StakeBar';
import { STATES } from './states';
import { UpdatedTrend } from './UpdatedTrend';
import type { ReadinessView, ReleaseReadinessProps } from './ReleaseReadiness.types';

const VIEWS: ReadonlyArray<{ value: ReadinessView; label: string }> = [
  { value: 'blocks', label: 'Blocks proposed' },
  { value: 'nodes', label: 'Nodes seen' },
];

/** Clients that don't tell peers their version, for security: Nimbus always, Lodestar on Mainnet since v2.0.0 */
const HIDES_VERSION_FROM_PEERS: ReadonlySet<string> = new Set(['nimbus', 'lodestar']);

/** Time left, ticking every second, over the activation time; after activation, that time alone */
function Activation({ at }: { at: number }): JSX.Element {
  const left = at - Math.floor(useNow() / 1000);
  const { days, hours, minutes, seconds } = secondsToCountdown(Math.max(0, left));
  const cells: Array<[number, string]> = [
    [days, 'days'],
    [hours, 'hours'],
    [minutes, 'min'],
    [seconds, 'sec'],
  ];
  return (
    <div className="shrink-0 lg:text-right">
      {left > 0 && (
        <div className="flex gap-5 lg:justify-end">
          {cells.map(([value, unit]) => (
            <div key={unit}>
              <div className="text-3xl/9 font-semibold tracking-tight text-foreground tabular-nums">
                {unit === 'days' ? value : String(value).padStart(2, '0')}
              </div>
              <div className="text-xs/5 text-foreground-70">{unit}</div>
            </div>
          ))}
        </div>
      )}
      <div className="mt-1 text-xs/5 text-foreground-70">
        {left > 0 ? 'Starts' : 'Started'} <Timestamp timestamp={at} format="long" className="text-foreground-70" />
      </div>
    </div>
  );
}

/** What a view counts, and what it takes for granted */
function ViewNote({
  view,
  active,
  day,
  unnamedShare,
}: {
  view: ReadinessView;
  active: boolean;
  day: string;
  unnamedShare: number;
}): JSX.Element {
  return (
    <p className="max-w-4xl text-xs/5 text-foreground-70">
      {view === 'blocks' ? (
        <>
          Estimated from the client versions shown in blocks proposed in the{' '}
          {active ? '24 hours before activation' : 'last 24 hours'}.
        </>
      ) : (
        <>
          Estimated from nodes seen on the network on {day} that hold as much data as a node with validators must. Each
          client counts for its share of stake, estimated from blocks. {formatShare(unnamedShare, 0)} of blocks name no
          client; this assumes their stake is split across clients like the rest.
        </>
      )}
    </p>
  );
}

function Legend({ shares, notes }: { shares: StateCounts; notes: Record<keyof StateCounts, string> }): JSX.Element {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
      {STATES.map(({ state, label, fillClassName }) => (
        <div key={state} className="grid grid-cols-auto-fill content-start gap-x-3">
          <dt className="col-span-2 grid grid-cols-subgrid items-center text-sm/6 font-medium text-foreground">
            <span aria-hidden className={clsx('size-4 rounded-xs', fillClassName)} />
            <span className="flex gap-2">
              {label}
              <span className="font-semibold tabular-nums">{formatShare(shares[state])}</span>
            </span>
          </dt>
          <dd className="col-start-2 text-xs/5 text-foreground-70">{notes[state]}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Who has to update, and to which version */
function Roles({ release }: { release: RequiredRelease }): JSX.Element {
  return (
    <ul className="grid gap-4 sm:grid-cols-3">
      {release.roles.map(({ who, todo, mustUpdate }) => {
        const Icon = mustUpdate ? ArrowPathIcon : CheckCircleIcon;
        return (
          <li key={who} className="flex gap-3">
            <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-foreground-60" />
            <div className="text-sm/6">
              <div className="font-medium text-foreground">{who}</div>
              <div className="text-foreground-70">{todo}</div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function ShareSkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <LoadingContainer className="h-15 w-64 rounded-sm" />
      <LoadingContainer className="my-7 h-14 rounded-sm" />
      <LoadingContainer className="h-11 rounded-sm" />
    </div>
  );
}

/**
 * A required consensus client release: how much stake runs it against the half it needs, the time left, what it
 * changes, who has to update and to what, and the updated share over time. Shares count proposed blocks or, on the
 * other view, nodes seen; the two are separate estimates.
 */
export function ReleaseReadiness({ release, activatesAt, view, onViewChange }: ReleaseReadinessProps): JSX.Element {
  const active = useNow(60_000) / 1000 >= activatesAt;
  const { summary, gained, unnamedShare, isLoading, error, retry } = useReleaseReadiness(release, activatesAt, view);
  const total = totalCount(summary.latest);
  const hasData = !error && !isLoading && total > 0;
  const shares = {
    updated: summary.latest.updated / total,
    unknown: summary.latest.unknown / total,
    old: summary.latest.old / total,
  };
  const conditional = Object.entries(release.conditionalVersions ?? {}).flatMap(([client, versions]) =>
    versions.map(version => `${formatClientName(client)} ${version}`)
  );
  const unknownNote =
    view === 'nodes'
      ? 'Version hidden or not known, or no release yet'
      : `No known version, no release yet, or a version that may not apply the change${conditional.length > 0 ? `, such as ${conditional.join(' or ')}` : ''}`;
  const pending = (release.pendingClients ?? []).map(formatClientName);
  const movedPoints = Math.abs((gained ?? 0) * 100).toFixed(1);

  return (
    <>
      <Card>
        <div className="flex flex-col gap-6">
          <div className="flex flex-col justify-between gap-5 lg:flex-row">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="text-2xl/8 font-semibold tracking-tight text-foreground">{release.displayName}</h1>
                <ForkStatusBadge isActive={active} isCurrent={false} />
              </div>
              <p className="mt-1 max-w-xl text-sm/6 text-foreground-70">{release.description}</p>
            </div>
            <Activation at={activatesAt} />
          </div>

          <div className="flex flex-col gap-4 border-t border-border pt-5">
            <div>
              <SegmentedControl
                options={VIEWS}
                value={view}
                onChange={onViewChange}
                ariaLabel="What to count"
                tone="neutral"
              />
            </div>
            {error ? (
              <Alert
                variant="error"
                title="Couldn't load client versions"
                actions={[{ label: 'Try again', onClick: retry }]}
              />
            ) : isLoading ? (
              <ShareSkeleton />
            ) : total === 0 ? (
              <p className="text-sm/6 text-foreground-70">
                {view === 'nodes' ? 'No nodes counted yet.' : 'No blocks in this window.'}
              </p>
            ) : (
              <>
                <div>
                  <div className="flex flex-wrap items-baseline gap-x-3">
                    <span className="text-5xl font-semibold tracking-tight text-success tabular-nums sm:text-6xl">
                      {formatShare(shares.updated)}
                    </span>
                    <span className="text-lg/7 text-foreground">of stake has updated</span>
                    {gained !== undefined && movedPoints !== '0.0' && (
                      <span className="text-sm/6 text-foreground-70 tabular-nums sm:ml-auto">
                        {gained > 0 ? 'Up' : 'Down'} {movedPoints} points in a day
                      </span>
                    )}
                  </div>
                  <StakeBar shares={shares} />
                </div>
                <Legend
                  shares={shares}
                  notes={{
                    updated: 'On a version that applies the change',
                    old: 'On an older version',
                    unknown: unknownNote,
                  }}
                />
                <ViewNote
                  view={view}
                  active={active}
                  day={formatDay(summary.trend.at(-1)?.time ?? 0)}
                  unnamedShare={unnamedShare}
                />
              </>
            )}
          </div>
        </div>
      </Card>

      {hasData && (
        <Card title="Updated stake over time">
          <UpdatedTrend trend={summary.trend} activatesAt={activatesAt} view={view} />
        </Card>
      )}

      <ReleaseFacts facts={release.facts} timeline={release.timeline} />

      <Card
        title="Who needs to update"
        footer={
          <div className="flex flex-col gap-1 text-xs/5 text-foreground-70">
            {pending.length > 0 && <p>No release yet: {pending.join(', ')}</p>}
            {release.roleNote && <p>{release.roleNote}</p>}
          </div>
        }
      >
        <div className="flex flex-col gap-6">
          <Roles release={release} />
          {hasData && (
            <ClientStake
              clients={summary.clients}
              otherLabel={view === 'nodes' ? 'Other clients' : 'Other or not shown'}
              versionHiddenBy={view === 'nodes' ? HIDES_VERSION_FROM_PEERS : undefined}
            />
          )}
        </div>
      </Card>
    </>
  );
}
