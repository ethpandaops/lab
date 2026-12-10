import type { JSX } from 'react';
import { Link } from '@tanstack/react-router';

import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Table } from '@/components/Lists/Table';
import { useScorecardRows, type ScorecardSourceState } from '@/pages/ethereum/forks/hooks/useScorecardRows';
import {
  SCORECARD_COLUMNS,
  SCORECARD_METRICS,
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
 * week after it and the last 7 days. Each measure loads on its own: one from a table with no rows on the network yet
 * reads "No data yet", and one whose table fails to load says so.
 */
export function GlamsterdamScorecard({
  activation,
  nowMs,
}: {
  activation: GlamsterdamActivation;
  nowMs: number;
}): JSX.Element {
  const spans = scorecardSpans(activation, nowMs);
  const { rows, states, isLoading } = useScorecardRows(scorecardDays(spans));

  const cell = (metric: ScorecardMetric, column: ScorecardColumn): JSX.Element | string => {
    const state = PRECEDENCE.find(s => metric.sources.some(source => states[source] === s));
    if (state === 'missing') return <span className="text-muted">No data yet</span>;
    if (state === 'error') return <span className="text-danger">Could not load</span>;
    if (state === 'loading') return <LoadingContainer className="h-4 w-16" />;
    const value = metric.value(rows, spans[column]);
    return value === null ? <span className="text-muted">-</span> : metric.format(value);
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
                  <div className="flex flex-col">
                    <span className="text-foreground">{metric.label}</span>
                    {metric.note && <span className="text-xs text-muted">{metric.note}</span>}
                  </div>
                ),
              },
              ...SCORECARD_COLUMNS.map(column => ({
                header: (
                  <div className="flex flex-col">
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
