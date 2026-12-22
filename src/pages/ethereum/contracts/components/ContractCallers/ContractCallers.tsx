import type { JSX, ReactNode } from 'react';
import { MultiLineChart } from '@/components/Charts/MultiLine';
import { formatAxisNumber } from '@/components/Charts/chartChrome';
import { RecipientCell } from '@/components/Ethereum/RecipientCell';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { Table } from '@/components/Lists/Table';
import { useNetwork } from '@/hooks/useNetwork';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useContractCalls } from '@/pages/ethereum/contracts/hooks/useContractCalls';
import type { ContractCalls } from '@/pages/ethereum/contracts/utils/contract-calls';
import { formatShare, hexToRgba } from '@/utils';
import { getDataVizColors } from '@/utils/dataVizColors';
import { spanLabel } from '@/utils/glamsterdam';
import { formatDayLabel } from '@/utils/time';

/** Callers the chart draws one by one */
const CHART_CALLERS = 5;

/** The card's finding: how much of the calling its listed callers do */
function headline({ total, callers, rest }: ContractCalls): string {
  const count = formatAxisNumber(total);
  if (rest.calls > 0)
    return `Its ${callers.length} most frequent callers made ${formatShare(1 - rest.calls / total)} of ${count} calls`;
  return callers.length === 1
    ? `One caller made all ${count} calls`
    : `${callers.length} callers made all ${count} calls`;
}

/** Who calls a contract: its calls day by day, split by the largest callers, and what share each made */
export function ContractCallers({ address }: { address: string }): JSX.Element {
  const { data, isLoading, isAvailable, error } = useContractCalls(address);
  const { currentNetwork } = useNetwork();
  const themeColors = useThemeColors();
  const palette = getDataVizColors().CHART_CATEGORICAL_COLORS;

  const charted = data?.callers.slice(0, CHART_CALLERS) ?? [];
  const others = data?.days.map(
    (_, i) =>
      (data.rest.byDay[i] ?? 0) + data.callers.slice(CHART_CALLERS).reduce((sum, c) => sum + (c.byDay[i] ?? 0), 0)
  );
  const largest = Math.max(1, ...(data?.callers.map(c => c.calls) ?? []));
  const rows: { key: string; name: ReactNode; calls: number; bar: boolean }[] = [
    ...(data?.callers.map(c => ({
      key: c.address,
      name: <RecipientCell address={c.address} owner={c.owner} />,
      calls: c.calls,
      bar: true,
    })) ?? []),
    ...(data && data.rest.calls > 0
      ? [{ key: 'rest', name: <span className="text-muted">Everyone else</span>, calls: data.rest.calls, bar: false }]
      : []),
  ];
  const first = data?.days[0];
  const last = data?.days.at(-1);

  if (error || !isAvailable || data?.total === 0) {
    return (
      <Card title="Who calls this contract">
        {error ? (
          <Alert variant="error" title="Could not load callers" description={error.message} />
        ) : (
          <p className="text-sm text-muted">
            {isAvailable
              ? `Nothing called this contract in the last ${data?.days.length} days.`
              : `Lab has no contract calls for ${currentNetwork?.display_name}.`}
          </p>
        )}
      </Card>
    );
  }

  return (
    <div className="grid items-start gap-4 *:min-w-0 xl:grid-cols-2">
      <PopoutCard
        title={data ? headline(data) : 'Who calls this contract'}
        subtitle={first && last ? spanLabel({ from: first, to: last }) : undefined}
        modalDescription="Every call made while a transaction runs counts, reads included. The caller is the contract that made the call, or the sender when a transaction calls this contract directly."
        anchorId="callers"
        modalSize="full"
        downloadFilename={`contract-callers-${address.slice(0, 10)}`}
      >
        {({ inModal }) =>
          isLoading || !data ? (
            <LoadingContainer className="h-90" />
          ) : (
            <MultiLineChart
              series={[
                ...charted.map((caller, i) => ({
                  name: caller.label,
                  color: palette[i % palette.length],
                  data: caller.byDay,
                })),
                { name: 'Everyone else', color: hexToRgba(themeColors.muted, 0.4), data: others ?? [] },
              ].map(series => ({ ...series, seriesType: 'bar' as const, stack: 'calls' }))}
              xAxis={{ type: 'category', labels: data.days.map(formatDayLabel) }}
              yAxis={{ name: 'Calls a day', min: 0 }}
              height={inModal ? 600 : 400}
              showLegend
              legendPosition="top"
            />
          )
        }
      </PopoutCard>
      <Card title="Largest callers">
        {isLoading || !data ? (
          <LoadingContainer className="h-90" />
        ) : (
          <Table
            variant="nested"
            data={rows}
            getRowKey={row => row.key}
            columns={[
              { header: 'Caller', accessor: row => row.name },
              {
                header: <span className="sr-only">Calls against the largest caller</span>,
                accessor: row =>
                  row.bar && (
                    <span
                      aria-hidden
                      className="block h-1.5 rounded-full bg-data-blue"
                      style={{ width: `${(row.calls / largest) * 100}%` }}
                    />
                  ),
                cellClassName: 'hidden sm:table-cell sm:w-1/4',
                headerClassName: 'hidden sm:table-cell',
              },
              {
                header: 'Calls',
                accessor: row => (
                  <>
                    <span className="sm:hidden">{formatAxisNumber(row.calls)}</span>
                    <span className="hidden sm:inline">{row.calls.toLocaleString()}</span>
                  </>
                ),
                cellClassName: 'text-right text-muted',
                headerClassName: 'text-right',
              },
              {
                header: 'Share',
                accessor: row => formatShare(row.calls / data.total),
                cellClassName: 'text-right font-semibold text-foreground',
                headerClassName: 'text-right',
              },
            ]}
          />
        )}
      </Card>
    </div>
  );
}
