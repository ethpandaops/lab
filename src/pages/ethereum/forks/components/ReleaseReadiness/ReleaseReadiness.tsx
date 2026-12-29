import { type JSX, useMemo } from 'react';
import { MultiLineChart } from '@/components/Charts/MultiLine';
import { ClientLabel } from '@/components/Ethereum/ClientLabel';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Table } from '@/components/Lists/Table';
import { useNow } from '@/hooks/useNow';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useVersionCounts } from '@/pages/ethereum/clients/hooks/useVersionCounts';
import {
  summariseReadiness,
  totalBlocks,
  type ClientReadiness,
  type ReleaseState,
} from '@/pages/ethereum/forks/utils/required-releases';
import { formatClientName } from '@/utils/graffiti';
import { formatShare } from '@/utils/number';
import { completeBucketEnd, formatDayLabel, toUtcDate } from '@/utils/time';
import type { ReleaseReadinessProps } from './ReleaseReadiness.types';

const DAY = 86400;
/** Days the trend covers, plus the one its first point looks back over */
const WINDOW_DAYS = 11;

const STATES: ReadonlyArray<{ state: ReleaseState; label: string; color: 'success' | 'muted' | 'warning' }> = [
  { state: 'updated', label: 'Updated', color: 'success' },
  { state: 'unknown', label: "Can't tell", color: 'muted' },
  { state: 'old', label: 'Not updated', color: 'warning' },
];

function ClientCell({ row }: { row: ClientReadiness }): JSX.Element {
  if (!row.client) return <span className="text-foreground">Other or not shown</span>;
  return (
    <span className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
      <ClientLabel client={row.client} noLink />
      <span className="font-mono text-xs/5 text-muted">{row.minVersion}</span>
    </span>
  );
}

function ReleaseReadinessSkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-3 gap-4">
        {STATES.map(({ state }) => (
          <LoadingContainer key={state} className="h-16 rounded-sm" />
        ))}
      </div>
      <LoadingContainer className="h-80 rounded-sm" />
      <LoadingContainer className="h-64 rounded-sm" />
    </div>
  );
}

/**
 * How much stake runs a required consensus client release, estimated from the versions in proposed blocks: updated,
 * not updated and unknown, over the last 24 hours or the day before activation, as a trend, and by client.
 */
export function ReleaseReadiness({ release, activatesAt }: ReleaseReadinessProps): JSX.Element {
  const colors = useThemeColors();
  const nowMs = useNow(60_000);
  const active = nowMs / 1000 >= activatesAt;
  const to = completeBucketEnd('hour', Math.min(nowMs, activatesAt * 1000));
  const from = to - WINDOW_DAYS * DAY;
  const { rows, isLoading, error } = useVersionCounts({ grain: 'hourly', layer: 'consensus', from, to });
  const summary = useMemo(() => summariseReadiness(rows, release, from, to), [rows, release, from, to]);
  const total = totalBlocks(summary.latest);
  const updated = Math.round((summary.latest.updated / total) * 100);
  const old = Math.round((summary.latest.old / total) * 100);
  // The remainder, so the three whole percentages add up to 100
  const percents: Record<ReleaseState, number> = { updated, unknown: 100 - updated - old, old };
  const conditional = Object.entries(release.conditionalVersions ?? {}).flatMap(([client, versions]) =>
    versions.map(version => `${formatClientName(client)} ${version}`)
  );

  return (
    <Card
      rounded
      title="Stake on the required version"
      subtitle={`Estimated from the client versions shown in blocks proposed in the ${active ? '24 hours before activation' : 'last 24 hours'}`}
    >
      {error ? (
        <Alert variant="error" title="Couldn't load client versions" />
      ) : isLoading ? (
        <ReleaseReadinessSkeleton />
      ) : total === 0 ? (
        <p className="text-sm/6 text-muted">No blocks in this window.</p>
      ) : (
        <div className="flex flex-col gap-6">
          <dl className="grid grid-cols-3 gap-4">
            {STATES.map(({ state, label, color }) => (
              <div key={state} className="border-t-4 pt-2" style={{ borderColor: colors[color] }}>
                <dt className="text-sm/6 text-muted">{label}</dt>
                <dd className="text-2xl font-semibold text-foreground tabular-nums sm:text-3xl">{percents[state]}%</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm/6 text-muted">
            Can&apos;t tell: the block shows no version, its client has no listed release, or its version may not
            include the change{conditional.length > 0 && `, such as ${conditional.join(' or ')}`}.
          </p>
          <MultiLineChart
            series={[
              ...STATES.map(({ state, label, color }) => ({
                name: label,
                data: summary.trend.map(({ counts }) =>
                  Number(((counts[state] / totalBlocks(counts)) * 100).toFixed(1))
                ),
                color: colors[color],
                stack: 'share',
                showArea: true,
                areaOpacity: 0.85,
                lineWidth: 0,
                showSymbol: false,
              })),
              {
                name: 'Half of stake',
                data: summary.trend.map(() => 50),
                color: colors.foreground,
                lineStyle: 'dashed' as const,
                showSymbol: false,
              },
            ]}
            xAxis={{
              type: 'category',
              labels: summary.trend.map(({ time }) => formatDayLabel(toUtcDate(time))),
              tooltipLabels: summary.trend.map(
                ({ time }) =>
                  `24 hours to ${new Date(time * 1000).toLocaleString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    hourCycle: 'h23',
                    timeZone: 'UTC',
                  })} UTC`
              ),
              name: 'UTC',
            }}
            yAxis={{ name: '% of stake', min: 0, max: 100 }}
            height={320}
            showLegend
            legendPosition="top"
          />
          <Table
            variant="nested"
            data={summary.clients}
            getRowKey={row => row.client ?? 'other'}
            columns={[
              {
                header: 'Client',
                accessor: row => <ClientCell row={row} />,
                cellClassName: 'max-sm:pr-1 max-sm:whitespace-normal',
              },
              ...STATES.map(({ state, label }) => ({
                header: label,
                accessor: (row: ClientReadiness) => formatShare(row.counts[state] / total),
                cellClassName: 'text-right tabular-nums text-foreground max-sm:px-2',
                headerClassName: 'text-right max-sm:px-2 max-sm:whitespace-normal',
              })),
            ]}
          />
        </div>
      )}
    </Card>
  );
}
