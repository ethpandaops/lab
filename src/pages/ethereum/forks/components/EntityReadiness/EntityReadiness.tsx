import { type JSX, useMemo, useState } from 'react';
import { MultiLineChart } from '@/components/Charts/MultiLine';
import { ClientLabel } from '@/components/Ethereum/ClientLabel';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Table } from '@/components/Lists/Table';
import clsx from 'clsx';
import { useNetwork } from '@/hooks/useNetwork';
import { useNow } from '@/hooks/useNow';
import { useThemeColors } from '@/hooks/useThemeColors';
import { formatDayLabel, toUtcDate } from '@/utils/time';
import type { DimValidatorLabel } from '@/api/types.gen';
import { useValidatorLabels } from '@/pages/ethereum/entities/hooks/useValidatorLabels';
import { labelName } from '@/pages/ethereum/entities/utils/labels';
import { REACH_OUT_DAYS_AFTER_FORK } from '@/pages/ethereum/forks/constants';
import { useEntityReachOut, type ReachOutRow } from '@/pages/ethereum/forks/hooks/useEntityReachOut';
import { useForkMinVersions } from '@/pages/ethereum/forks/hooks/useForkMinVersions';

export interface EntityReadinessProps {
  /** Consensus fork name, e.g. gloas */
  fork: string;
  /** When the fork activates (unix seconds) */
  activatesAt: number;
}

/** The 24 hours the table reads: up to now, or up to the fork once it has activated */
type Span = 'now' | 'before';

/** Versions a row lists; the rest show in the overflow line's tooltip */
const MAX_BEHIND_SHOWN = 2;

/** How long ago a time was: minutes or hours within a day, else the UTC date and time */
function formatAgo(seconds: number, nowSeconds: number): string {
  const minutes = Math.max(0, Math.round((nowSeconds - seconds) / 60));
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
  return `${new Date(seconds * 1000).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'UTC',
  })} UTC`;
}

/** The row's operator, over its share of stake and when it last proposed on an old client */
function GroupName({
  row,
  labels,
  nowSeconds,
}: {
  row: ReachOutRow;
  labels: ReadonlyMap<string, DimValidatorLabel>;
  nowSeconds: number;
}): JSX.Element {
  return (
    <span className="flex flex-col">
      <span className="font-medium text-foreground">{labelName(labels, row.operator)}</span>
      <span className="text-xs/5 text-muted md:hidden">{(row.stakeShare * 100).toFixed(1)}% of stake</span>
      <span className="text-xs/5 text-muted md:hidden">Last seen {formatAgo(row.lastBelow, nowSeconds)}</span>
    </span>
  );
}

/**
 * Each version below the minimum and the version it needs: the first few on a phone, each over two lines, and all of
 * them on wider screens, each on one line
 */
function Versions({ row }: { row: ReachOutRow }): JSX.Element {
  return (
    <ul className="flex flex-col gap-1 md:flex-row md:flex-wrap md:gap-x-6 md:gap-y-1">
      {row.behind.map((behind, index) => (
        <li
          key={`${behind.layer}:${behind.client}@${behind.version}`}
          className={clsx(
            'flex-col md:flex md:flex-row md:items-center md:gap-2',
            index < MAX_BEHIND_SHOWN ? 'flex' : 'hidden'
          )}
        >
          <ClientLabel client={behind.client} noLink />
          <span className="font-mono text-xs/5 whitespace-nowrap">
            <span className="text-muted">{behind.version}</span>
            <span aria-label="needs" className="px-1 text-muted">
              →
            </span>
            <span className="text-foreground">{behind.needs}</span>
          </span>
        </li>
      ))}
      {row.behind.length > MAX_BEHIND_SHOWN && (
        <li
          className="text-xs/5 text-muted md:hidden"
          title={row.behind
            .slice(MAX_BEHIND_SHOWN)
            .map(behind => `${behind.client} ${behind.version} → ${behind.needs}`)
            .join('\n')}
        >
          {row.behind.length - MAX_BEHIND_SHOWN} more
        </li>
      )}
    </ul>
  );
}

/**
 * Operator organisations, or organisations for validators without one, with over 1% of stake whose blocks in the last 24 hours, or once the fork has activated the
 * 24 hours before it, ran a consensus or execution client below the fork's minimum. Renders nothing for forks without
 * minimum versions.
 */
export function EntityReadiness({ fork, activatesAt }: EntityReadinessProps): JSX.Element | null {
  const minVersions = useForkMinVersions(fork);
  const { currentNetwork } = useNetwork();
  const themeColors = useThemeColors();
  const nowSeconds = useNow(60_000) / 1000;
  const active = nowSeconds >= activatesAt;
  const recentFork = nowSeconds < activatesAt + REACH_OUT_DAYS_AFTER_FORK * 86400;
  const [chosenSpan, setChosenSpan] = useState<Span | undefined>(undefined);
  const span: Span = active ? (chosenSpan ?? (recentFork ? 'before' : 'now')) : 'now';
  const { rows, forecast, isLoading, error, lookupError } = useEntityReachOut(
    minVersions,
    span === 'before' ? activatesAt : undefined
  );
  const ids = rows.map(row => row.operator);
  const operatorLabels = useValidatorLabels('operator_organisation', ids).labels;
  const organisationLabels = useValidatorLabels('organisation', ids).labels;
  const labels = useMemo(
    () => new Map([...organisationLabels, ...operatorLabels]),
    [organisationLabels, operatorLabels]
  );

  if (minVersions.consensus.size === 0 && minVersions.execution.size === 0) return null;

  return (
    <Card
      rounded
      title="Operators on old clients"
      subtitle={
        span === 'before'
          ? 'Operators over 1% of stake whose blocks in the day before the fork ran a client older than it needs.'
          : 'Operators over 1% of stake whose blocks in the last day ran a client older than this fork needs.'
      }
      actions={
        active && (
          <SegmentedControl
            options={[
              { value: 'before', label: 'Day before the fork' },
              { value: 'now', label: 'Last day' },
            ]}
            value={span}
            onChange={setChosenSpan}
            ariaLabel="Window"
          />
        )
      }
    >
      {error ? (
        <Alert variant="error" title="Couldn't load this table" description={error.message} />
      ) : isLoading ? (
        <LoadingContainer className="h-64 rounded-sm" />
      ) : (
        <>
          {!active && forecast && (
            <p
              className={clsx(
                'mb-4 text-sm/6 font-medium',
                forecast.dropShare >= forecast.marginShare ? 'text-danger' : 'text-foreground'
              )}
            >
              Graffiti suggests about {Math.round(forecast.dropShare * 100)}% of stake drops off at the fork;{' '}
              {currentNetwork?.display_name ?? 'the network'}{' '}
              {forecast.dropShare >= forecast.marginShare ? 'would stop finalizing.' : 'should keep finalizing.'}
            </p>
          )}
          {forecast && forecast.hourly.length > 1 && (
            <div className="mb-4">
              <MultiLineChart
                series={[
                  {
                    name: 'Stake on old clients',
                    data: forecast.hourly.map(hour => Number((hour.dropShare * 100).toFixed(1))),
                    color: themeColors.danger,
                    showSymbol: false,
                  },
                  {
                    name: 'Finality limit',
                    data: forecast.hourly.map(hour => Number((hour.marginShare * 100).toFixed(1))),
                    color: themeColors.muted,
                    lineStyle: 'dashed',
                    showSymbol: false,
                  },
                ]}
                xAxis={{
                  type: 'category',
                  labels: forecast.hourly.map(hour => formatDayLabel(toUtcDate(hour.hour))),
                  tooltipLabels: forecast.hourly.map(
                    hour =>
                      `${new Date(hour.hour * 1000).toLocaleString('en-US', {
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
                yAxis={{ name: '% of stake, 6h average', min: 0 }}
                height={200}
                showLegend
                legendPosition="top"
              />
            </div>
          )}
          {lookupError && (
            <div className="mb-4">
              <Alert variant="warning" title="Couldn't load the forecast" />
            </div>
          )}
          {rows.length === 0 ? (
            <p className="text-sm/6 text-muted">None in this window.</p>
          ) : (
            <Table
              variant="nested"
              data={rows}
              getRowKey={row => row.key}
              columns={[
                {
                  header: 'Operator',
                  accessor: row => <GroupName row={row} labels={labels} nowSeconds={nowSeconds} />,
                  cellClassName: 'align-top',
                },
                {
                  header: 'Stake',
                  accessor: row => `${(row.stakeShare * 100).toFixed(1)}%`,
                  cellClassName: 'hidden md:table-cell align-top tabular-nums text-foreground',
                  headerClassName: 'hidden md:table-cell',
                },
                {
                  header: 'Blocks on old clients',
                  accessor: row => `${row.below.toLocaleString()} of ${row.known.toLocaleString()} checked`,
                  cellClassName: 'hidden md:table-cell align-top tabular-nums whitespace-nowrap',
                  headerClassName: 'hidden md:table-cell whitespace-nowrap',
                },
                {
                  header: 'Last seen',
                  accessor: row => formatAgo(row.lastBelow, nowSeconds),
                  cellClassName: 'hidden md:table-cell align-top tabular-nums whitespace-nowrap',
                  headerClassName: 'hidden md:table-cell whitespace-nowrap',
                },
                { header: 'Runs → needs', accessor: row => <Versions row={row} />, cellClassName: 'align-top' },
              ]}
            />
          )}
          {forecast && !lookupError && (
            <p className="mt-4 text-sm/6 text-muted">
              Everyone under 1% of stake: about {Math.round(forecast.otherShare * 100)}% of stake on old clients.
            </p>
          )}
        </>
      )}
    </Card>
  );
}
