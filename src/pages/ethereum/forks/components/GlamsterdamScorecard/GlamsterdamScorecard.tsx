import type { JSX } from 'react';
import { Link } from '@tanstack/react-router';

import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Table } from '@/components/Lists/Table';
import { useScorecardRows, type ScorecardSourceState } from '@/pages/ethereum/forks/hooks/useScorecardRows';
import {
  SCORECARD_COLUMNS,
  SCORECARD_METRICS,
  metricDataStart,
  scorecardDays,
  scorecardSpans,
  type ScorecardColumn,
  type ScorecardMetric,
} from '@/pages/ethereum/forks/utils/scorecard';
import { spanLabel, type GlamsterdamActivation } from '@/utils/glamsterdam';
import { formatDayLabel } from '@/utils/time';

const COLUMN_LABELS: Record<ScorecardColumn, string> = {
  before: 'Week before',
  after: 'Week after',
  latest: 'Last 7 days',
};

const PRECEDENCE: ScorecardSourceState[] = ['missing', 'error', 'loading', 'ready'];

/**
 * Glamsterdam's before and after on the current network: headline measures for the week before the fork day, the
 * week after it and the last 7 days. Each measure loads on its own: one from a table with no rows for a span reads
 * "No data yet", naming the table's first day when the fetched rows show it, one the fork introduced reads "n/a" the
 * week before, and one whose table fails to load says so.
 */
export function GlamsterdamScorecard({
  activation,
  nowMs,
}: {
  activation: GlamsterdamActivation;
  nowMs: number;
}): JSX.Element {
  const spans = scorecardSpans(activation, nowMs);
  const days = scorecardDays(spans);
  const { rows, states, isLoading } = useScorecardRows(days);

  const cell = (metric: ScorecardMetric, column: ScorecardColumn): JSX.Element | string => {
    if (column === 'before' && !metric.existsBeforeFork) return <span className="text-muted">n/a</span>;
    const state = PRECEDENCE.find(s => metric.sources.some(source => states[source] === s));
    if (state === 'missing') return <span className="whitespace-normal text-muted">No data yet</span>;
    if (state === 'error') return <span className="whitespace-normal text-danger">Could not load</span>;
    if (state === 'loading') return <LoadingContainer className="h-4 w-16" />;
    const value = metric.value(rows, spans[column]);
    if (value !== null) return metric.format(value);
    const start = metricDataStart(metric, rows, spans[column], days);
    return (
      <span className="flex flex-col whitespace-normal text-muted">
        No data yet
        {start && <span className="text-xs">From {formatDayLabel(start)}</span>}
      </span>
    );
  };

  return (
    <Card
      title="Before and after"
      subtitle={`The fork day, ${formatDayLabel(activation.day)}, is left out of both weeks`}
      allowContentOverflow
    >
      {isLoading && <LoadingContainer className="h-80 w-full rounded-sm" shimmer={false} />}
      {!isLoading && (
        <div className="flex flex-col gap-4">
          <Table
            variant="nested"
            data={SCORECARD_METRICS}
            getRowKey={metric => metric.id}
            columns={[
              {
                header: 'Measure',
                accessor: metric => (
                  <div className="flex min-w-28 flex-col whitespace-normal">
                    {metric.link ? (
                      <Link to={metric.link} className="text-primary hover:underline">
                        {metric.label}
                      </Link>
                    ) : (
                      <span className="text-foreground">{metric.label}</span>
                    )}
                    {metric.note && <span className="text-xs text-muted">{metric.note}</span>}
                  </div>
                ),
              },
              ...SCORECARD_COLUMNS.map(column => ({
                header: (
                  <div className="flex flex-col whitespace-normal">
                    <span>{COLUMN_LABELS[column]}</span>
                    <span className="text-xs font-normal text-muted">{spanLabel(spans[column])}</span>
                  </div>
                ),
                accessor: (metric: ScorecardMetric) => cell(metric, column),
                cellClassName: 'tabular-nums whitespace-nowrap',
              })),
            ]}
          />
          <Link
            to="/ethereum/execution/repricing"
            search={{ t: 'fork' }}
            className="text-sm text-primary hover:underline"
          >
            Transactions that ran out of gas around the fork
          </Link>
        </div>
      )}
    </Card>
  );
}
