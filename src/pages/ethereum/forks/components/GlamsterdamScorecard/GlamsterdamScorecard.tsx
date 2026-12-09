import type { JSX } from 'react';
import { Link } from '@tanstack/react-router';

import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Table } from '@/components/Lists/Table';
import { useScorecardRows } from '@/pages/ethereum/forks/hooks/useScorecardRows';
import {
  SCORECARD_COLUMNS,
  SCORECARD_METRICS,
  scorecardDays,
  scorecardSpans,
  type ScorecardColumn,
  type ScorecardMetric,
} from '@/pages/ethereum/forks/utils/scorecard';
import { formatDayLabel } from '@/pages/ethereum/validators/utils/overview';
import type { DaySpan, GlamsterdamActivation } from '@/utils/glamsterdam';

const COLUMN_LABELS: Record<ScorecardColumn, string> = {
  before: 'Week before',
  after: 'Week after',
  latest: 'Last 7 days',
};

const spanLabel = ({ from, to }: DaySpan): string => `${formatDayLabel(from)} to ${formatDayLabel(to)}`;

/**
 * Glamsterdam's before and after on the current network: headline measures for the week before the fork day, the
 * week after it and the last 7 days. Measures from tables with no rows on the network yet read "Not collected yet".
 */
export function GlamsterdamScorecard({ activation }: { activation: GlamsterdamActivation }): JSX.Element {
  const spans = scorecardSpans(activation);
  const { rows, missing, isLoading, error } = useScorecardRows(scorecardDays(spans));

  const cell = (metric: ScorecardMetric, column: ScorecardColumn): JSX.Element | string => {
    if (missing.has(metric.source)) return <span className="text-muted">Not collected yet</span>;
    const value = metric.value(rows, spans[column]);
    return value === null ? <span className="text-muted">-</span> : metric.format(value);
  };

  return (
    <Card
      title="Before and after"
      subtitle={`The fork day, ${formatDayLabel(activation.day)}, is left out of both weeks`}
      allowContentOverflow
    >
      {error && <Alert variant="error" title="Could not load the scorecard" description={error.message} />}
      {!error && isLoading && <LoadingContainer className="h-80 w-full rounded-sm" shimmer={false} />}
      {!error && !isLoading && (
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
