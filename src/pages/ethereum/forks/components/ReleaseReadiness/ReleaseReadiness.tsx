import type { JSX } from 'react';
import clsx from 'clsx';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { OutLink, PanelNote } from '@/components/Overlays/PanelNote';
import { useNetwork } from '@/hooks/useNetwork';
import { useNow } from '@/hooks/useNow';
import { Activation, ForkStatusBadge } from '@/pages/ethereum/forks/components/ForkShared';
import { ReleaseActions } from '@/pages/ethereum/forks/components/ReleaseActions';
import { useReleaseReadiness, type Forecast } from '@/pages/ethereum/forks/hooks/useReleaseReadiness';
import {
  BLOCK_WINDOW_HOURS,
  missedSlots,
  formatUpdatedShare,
  totalCount,
  type RequiredRelease,
  type StakeCounted,
  type StateCounts,
  type TrendPoint,
} from '@/pages/ethereum/forks/utils/required-releases';
import { formatShare } from '@/utils/number';
import { formatDay } from '@/pages/ethereum/forks/utils/format-day';
import { blocksScene, chartScene } from './noteScenes';
import { Headline } from './Headline';
import { ShareChart } from './ShareChart';
import { StakeByGroup } from './StakeByGroup';
import { StakeSwitch } from './StakeSwitch';
import type { ReleaseReadinessProps } from './ReleaseReadiness.types';

const count = (blocks: number): string => blocks.toLocaleString('en-US');

/** How the updated share comes about */
function BarNote({
  release,
  counts,
  active,
  stake,
  networkName,
  missed,
}: {
  release: RequiredRelease;
  /** Blocks of all stake */
  counts: StateCounts;
  active: boolean;
  stake: StakeCounted;
  networkName: string;
  /** The part (0-1) of slots without a block, when it is enough to matter */
  missed: number | undefined;
}): JSX.Element {
  const all = totalCount(counts);
  const known = counts.updated + counts.old;
  const isKnown = stake === 'known';
  const result = formatUpdatedShare(counts.updated / (isKnown ? known : all));
  return (
    <PanelNote
      about="updated stake"
      scene={blocksScene({ counts, isKnown, result })}
      steps={[
        {
          key: 'take',
          text: `Take every ${networkName} block ${active ? `in the ${BLOCK_WINDOW_HOURS} hours before activation` : `of the last ${BLOCK_WINDOW_HOURS} hours`}: ${count(all)}.`,
        },
        { key: 'read', text: 'Read the client version from its graffiti, a short text in each block.' },
        {
          key: 'compare',
          text: (
            <>
              Compare it with the <OutLink href={release.versionList.href}>{release.versionList.label}</OutLink>:
              updated or not. Can&apos;t tell means no readable version, or one not known to apply the change.
            </>
          ),
        },
        {
          key: 'divide',
          text: isKnown
            ? `Leave out can't tell, then divide: ${count(counts.updated)} of ${count(known)} is ${result}.`
            : `Divide: ${count(counts.updated)} of ${count(all)} is ${result}.`,
        },
      ]}
      doubts={[
        {
          question: 'Why blocks?',
          answer: `Validators are picked to make them in proportion to stake, so a share of blocks is close to the same share of stake.${missed === undefined ? '' : ' Offline validators make none, so they are left out.'}`,
        },
      ]}
    />
  );
}

/** How the measured line comes about and, until activation, the projected one */
function ChartNote({
  release,
  trend,
  stake,
  forecast,
}: {
  release: RequiredRelease;
  trend: TrendPoint[];
  stake: StakeCounted;
  /** Left out once there is nothing to project */
  forecast?: Forecast;
}): JSX.Element {
  const { projection } = release;
  const last = trend.at(-1);
  const now = last ? formatUpdatedShare(last.counts.updated / totalCount(last.counts)) : '';
  // Of the stake that can be told, the same updates are a larger share
  const times = stake === 'known' ? 1 / (1 - (forecast?.unknownShare ?? 0)) : 1;
  const points = forecast?.points.map(point => ({
    ...point,
    middle: point.middle * times,
    low: point.low * times,
    high: Math.min(1, point.high * times),
  }));
  const end = points?.at(-1);
  const [low, middle, high] = [end?.low, end?.middle, end?.high].map(value => formatUpdatedShare(value ?? 0, 0));
  return (
    <PanelNote
      about="the chart"
      scene={chartScene({ trend, points, middle: middle! })}
      steps={
        end && projection
          ? [
              {
                key: 'measured',
                text: `Solid line: the updated share of the ${BLOCK_WINDOW_HOURS} hours up to each point, now ${now}. Dots are single hours.`,
              },
              {
                key: 'past',
                text: `Look at how fast each client's past releases spread, as far back as ${projection.releasesSince}.`,
              },
              {
                key: 'ahead',
                text: 'Dashes: let blocks on an old version update at that pace, plus the extra seen well before past hard forks.',
              },
              {
                key: 'range',
                text: `That gives ${middle} by ${formatDay(end.time)}. The range, ${low} to ${high}, is how far 8 in 10 tests on past releases missed, then raised for that extra.`,
              },
            ]
          : [
              { key: 'line', text: `Line: the updated share of the ${BLOCK_WINDOW_HOURS} hours up to each point.` },
              { key: 'dots', text: 'Dots: the share of each single hour, which jumps around more.' },
            ]
      }
      doubts={
        end
          ? [
              {
                question: 'How sure is it?',
                answer: "It's an estimate. The extra is untested, and a late rush isn't in it.",
              },
            ]
          : [{ question: 'Why 12 hours?', answer: 'Long enough to be steady, short enough to follow updates.' }]
      }
    />
  );
}

/**
 * A required consensus client release: how much stake runs it against the half it needs, the time left, what it
 * changes, who has to update and to what, and where the updated share is heading. Shares count proposed blocks, of all
 * stake or of the part that can be told.
 */
export function ReleaseReadiness({
  release,
  activatesAt,
  stake,
  onStakeChange,
  by,
  onByChange,
}: ReleaseReadinessProps): JSX.Element {
  const { currentNetwork } = useNetwork();
  const active = useNow(60_000) / 1000 >= activatesAt;
  const { summary, rows, latest, to, gained, unknownShare, peak, forecast, isComplete, isLoading, error, retry } =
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
  const known = summary.latest.updated + summary.latest.old;
  // Known stake leaves out of the summary what the note shows being left out
  const allCounts =
    stake === 'known'
      ? { ...summary.latest, unknown: Math.round((known * unknownShare) / (1 - unknownShare)) }
      : summary.latest;
  const counted = active
    ? `${BLOCK_WINDOW_HOURS} hours of blocks before activation`
    : `Last ${BLOCK_WINDOW_HOURS} hours of blocks`;
  const missed = missedSlots(latest);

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
            </div>
            <Activation at={activatesAt} className="md:text-right" />
          </div>

          <ReleaseActions release={release} activatesAt={activatesAt} />
        </div>
      </Card>

      <Card>
        <div className="grid gap-x-8 gap-y-4 lg:grid-cols-2">
          <div className={clsx('flex min-w-0 flex-col items-start gap-3', !hasData && !isLoading && 'lg:col-span-2')}>
            <div className="@container flex w-full items-center gap-3">
              <StakeSwitch stake={stake} onChange={onStakeChange} />
              {hasData && (
                <BarNote
                  release={release}
                  counts={allCounts}
                  active={active}
                  stake={stake}
                  networkName={currentNetwork?.display_name ?? ''}
                  missed={missed}
                />
              )}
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
                <Headline shares={shares} stake={stake} active={active} gained={gained} />
                <p className="text-xs/5 text-foreground-70">
                  {counted}.{' '}
                  {stake === 'known'
                    ? `Leaves out ${formatShare(unknownShare, 0)} we can't tell.`
                    : 'Real share likely higher.'}
                  {missed !== undefined && ` No block in ${formatShare(missed, 0)} of slots.`}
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
                note={
                  <ChartNote
                    release={release}
                    trend={summary.trend}
                    stake={stake}
                    forecast={active ? undefined : forecast}
                  />
                }
              />
              {first && was && (active || (forecast && moved)) && (
                <p className="mt-1 text-xs/5 text-foreground-70">
                  {formatDay(Date.parse(first.on) / 1000)} estimate: {was.middle}% ({was.low}% to {was.high}%).
                </p>
              )}
            </div>
          )}
        </div>
      </Card>

      <StakeByGroup
        release={release}
        to={to}
        clientBlocks={hasData ? latest : undefined}
        trend={summary.trend}
        rows={rows}
        isToday={!active}
        isLoading={isLoading}
        by={by}
        onByChange={onByChange}
        stake={stake}
      />
    </>
  );
}
