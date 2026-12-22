import { type JSX, useMemo, useCallback, useState } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { ArrowTrendingUpIcon, ArrowTrendingDownIcon } from '@heroicons/react/24/solid';
import clsx from 'clsx';
import { Container } from '@/components/Layout/Container';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Card } from '@/components/Layout/Card';
import { Header } from '@/components/Layout/Header';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { MultiLineChart } from '@/components/Charts/MultiLine';
import { formatSmartDecimal } from '@/utils';
import { useGlamsterdam } from '@/hooks/useGlamsterdam';
import { useNetwork } from '@/hooks/useNetwork';
import type { GlamsterdamWindow } from '@/utils/glamsterdam';
import { useStateSizeData, useStateDelta, type DeltaTimeframe } from './hooks';
import { StateGasSection, StateSizeSkeleton, TokenStorageShareCard } from './components';
import { STATE_GAS_TABLES } from './constants';

const TIMEFRAME_OPTIONS: { value: DeltaTimeframe; label: string }[] = [
  { value: 'daily', label: '1d' },
  { value: 'weekly', label: '7d' },
  { value: 'monthly', label: '30d' },
  { value: 'yearly', label: '1Y' },
  { value: 'all', label: 'All' },
];

function formatBytes(bytes: number): string {
  const gib = bytes / (1024 * 1024 * 1024);
  if (gib >= 1024) {
    return `${(gib / 1024).toFixed(2)} TiB`;
  }
  return `${gib.toFixed(2)} GiB`;
}

function formatDeltaBytes(bytes: number): string {
  const absBytes = Math.abs(bytes);
  const sign = bytes >= 0 ? '+' : '-';

  if (absBytes >= 1024 * 1024 * 1024) {
    return `${sign}${(absBytes / (1024 * 1024 * 1024)).toFixed(2)} GiB`;
  }
  if (absBytes >= 1024 * 1024) {
    return `${sign}${(absBytes / (1024 * 1024)).toFixed(2)} MiB`;
  }
  if (absBytes >= 1024) {
    return `${sign}${(absBytes / 1024).toFixed(2)} KiB`;
  }
  return `${sign}${absBytes.toFixed(0)} B`;
}

/**
 * How big the state is and how it has grown, from daily size snapshots, and since Glamsterdam what its state gas paid
 * for and who paid it. A network with only one of the two shows that one.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate({ from: '/ethereum/execution/state-growth' });
  const search = useSearch({ from: '/ethereum/execution/state-growth' });
  const stateGasWindow: GlamsterdamWindow = search.t ?? '30d';
  const stateGas = useGlamsterdam(STATE_GAS_TABLES, stateGasWindow);
  const { data, isLoading, error } = useStateSizeData();
  const { currentNetwork } = useNetwork();
  const [timeframe, setTimeframe] = useState<DeltaTimeframe>('all');
  const delta = useStateDelta(data, timeframe);
  const latestData = delta?.latest;
  // The first day's state is tiny, so a percentage change against it is meaningless
  const showPercentChange = timeframe !== 'all';

  const chartData = useMemo(() => {
    if (!data || data.length === 0) return null;

    const labels = data.map(item => item.dateLabel);
    const bytesToGB = (bytes: number): number => bytes / (1024 * 1024 * 1024);

    return {
      labels,
      totalValues: data.map(item => bytesToGB(item.total_bytes)),
      series: [
        {
          name: 'Account Trie',
          data: data.map(item => bytesToGB(item.account_trienode_bytes)),
          showArea: true,
          stack: 'total',
        },
        {
          name: 'Storage Tries',
          data: data.map(item => bytesToGB(item.storage_trienode_bytes)),
          showArea: true,
          stack: 'total',
        },
        {
          name: 'Contract Codes',
          data: data.map(item => bytesToGB(item.contract_code_bytes)),
          showArea: true,
          stack: 'total',
        },
      ],
    };
  }, [data]);

  const tooltipFormatter = useCallback(
    (params: unknown): string => {
      const dataPoints = Array.isArray(params) ? params : [params];
      let html = '';

      if (dataPoints.length > 0 && dataPoints[0]) {
        const firstPoint = dataPoints[0] as { axisValue?: string; dataIndex?: number };
        if (firstPoint.axisValue !== undefined) {
          html += `<div style="margin-bottom: 8px; font-weight: 600; font-size: 13px;">${firstPoint.axisValue}</div>`;
        }

        if (chartData && firstPoint.dataIndex !== undefined) {
          const totalValue = chartData.totalValues[firstPoint.dataIndex];
          if (totalValue !== undefined) {
            html += `<div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px; padding-bottom: 8px; border-bottom: 1px solid rgba(128, 128, 128, 0.2);">`;
            html += `<span style="font-weight: 500;">Total:</span>`;
            html += `<span style="font-weight: 700; margin-left: auto; font-size: 14px;">${formatSmartDecimal(totalValue, 2)} GiB</span>`;
            html += `</div>`;
          }
        }
      }

      dataPoints.forEach(point => {
        const p = point as {
          marker?: string;
          seriesName?: string;
          value?: number | [number, number];
        };

        if (p.marker && p.seriesName !== undefined) {
          const yValue = Array.isArray(p.value) ? p.value[1] : p.value;
          if (yValue !== undefined && yValue !== null) {
            const total = chartData?.totalValues[(dataPoints[0] as { dataIndex?: number })?.dataIndex ?? 0] ?? 1;
            const percentage = ((yValue / total) * 100).toFixed(1);
            html += `<div style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px;">`;
            html += p.marker;
            html += `<span>${p.seriesName}:</span>`;
            html += `<span style="margin-left: auto; opacity: 0.7;">${percentage}%</span>`;
            html += `<span style="font-weight: 600; min-width: 70px; text-align: right;">${formatSmartDecimal(yValue, 2)} GiB</span>`;
            html += `</div>`;
          }
        }
      });

      return html;
    },
    [chartData]
  );

  const totalIsPositive = delta ? delta.total.delta >= 0 : true;
  const TotalIcon = totalIsPositive ? ArrowTrendingUpIcon : ArrowTrendingDownIcon;

  return (
    <Container>
      <Header title="State Growth" description="How big Ethereum's state is, and how fast it grows" />

      {isLoading && <StateSizeSkeleton />}

      {error && (
        <Card rounded className="p-6">
          <p className="text-danger">Failed to load state size data: {error.message}</p>
        </Card>
      )}

      {data?.length === 0 && !stateGas.span && stateGas.status !== 'loading' && (
        <Card rounded>
          <p className="text-sm text-muted">State size data isn&apos;t available on {currentNetwork?.display_name}.</p>
        </Card>
      )}

      {chartData && latestData && delta && (
        <div className="space-y-6">
          {/* Stats: current sizes and their change over the chosen timeframe */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted">Change over</span>
              <SegmentedControl
                ariaLabel="Change over"
                options={TIMEFRAME_OPTIONS}
                value={timeframe}
                onChange={setTimeframe}
              />
              <p className="text-xs text-muted tabular-nums">
                {delta.previousDate} → {delta.currentDate}
              </p>
            </div>

            <div className="flex flex-col gap-4 lg:flex-row lg:items-stretch lg:gap-12">
              {/* Total State Size */}
              <div className="flex shrink-0 flex-col justify-center">
                <p className="text-xs font-medium text-muted">Total State Size</p>
                <span className="mt-1 text-6xl font-bold text-foreground tabular-nums">
                  {formatBytes(latestData.total_bytes)}
                </span>
                <div className="mt-2 flex items-center gap-3">
                  <div
                    className={clsx(
                      'flex items-center gap-1.5 rounded-sm px-2 py-1',
                      totalIsPositive ? 'bg-warning-10 text-warning' : 'bg-success-10 text-success'
                    )}
                  >
                    <TotalIcon className="size-4" />
                    <span className="text-sm font-semibold tabular-nums">{formatDeltaBytes(delta.total.delta)}</span>
                  </div>
                  {showPercentChange && (
                    <span
                      className={clsx(
                        'text-sm font-medium tabular-nums',
                        totalIsPositive ? 'text-warning' : 'text-success'
                      )}
                    >
                      {delta.total.percentChange >= 0 ? '+' : ''}
                      {delta.total.percentChange.toFixed(3)}%
                    </span>
                  )}
                </div>
              </div>

              {/* Metric Cards: Account Trie, Storage Tries, Contract Codes */}
              <div className="grid min-w-0 flex-1 grid-cols-1 gap-4 sm:grid-cols-3">
                {/* Account Trie */}
                <Card rounded className="p-3">
                  <p className="text-xs font-medium text-muted">Account Trie</p>
                  <p className="mt-0.5 text-2xl font-bold text-foreground tabular-nums">
                    {formatBytes(latestData.account_trienode_bytes)}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span
                      className={clsx(
                        'rounded-sm px-1.5 py-0.5 text-xs font-medium tabular-nums',
                        delta.accounts.bytes.delta >= 0 ? 'bg-warning-10 text-warning' : 'bg-success-10 text-success'
                      )}
                    >
                      {formatDeltaBytes(delta.accounts.bytes.delta)}
                    </span>
                    {showPercentChange && (
                      <span
                        className={clsx(
                          'text-xs font-medium tabular-nums',
                          delta.accounts.bytes.delta >= 0 ? 'text-warning' : 'text-success'
                        )}
                      >
                        {delta.accounts.bytes.percentChange >= 0 ? '+' : ''}
                        {delta.accounts.bytes.percentChange.toFixed(3)}%
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-sm text-muted tabular-nums">
                    Account Leaves: {latestData.accounts.toLocaleString()} ({formatBytes(latestData.account_bytes)})
                  </p>
                </Card>

                {/* Storage Tries */}
                <Card rounded className="p-3">
                  <p className="text-xs font-medium text-muted">Storage Tries</p>
                  <p className="mt-0.5 text-2xl font-bold text-foreground tabular-nums">
                    {formatBytes(latestData.storage_trienode_bytes)}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span
                      className={clsx(
                        'rounded-sm px-1.5 py-0.5 text-xs font-medium tabular-nums',
                        delta.storage.bytes.delta >= 0 ? 'bg-warning-10 text-warning' : 'bg-success-10 text-success'
                      )}
                    >
                      {formatDeltaBytes(delta.storage.bytes.delta)}
                    </span>
                    {showPercentChange && (
                      <span
                        className={clsx(
                          'text-xs font-medium tabular-nums',
                          delta.storage.bytes.delta >= 0 ? 'text-warning' : 'text-success'
                        )}
                      >
                        {delta.storage.bytes.percentChange >= 0 ? '+' : ''}
                        {delta.storage.bytes.percentChange.toFixed(3)}%
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-sm text-muted tabular-nums">
                    Storage Leaves: {latestData.storages.toLocaleString()} ({formatBytes(latestData.storage_bytes)})
                  </p>
                </Card>

                {/* Contract Codes */}
                <Card rounded className="p-3">
                  <p className="text-xs font-medium text-muted">Contract Codes</p>
                  <p className="mt-0.5 text-2xl font-bold text-foreground tabular-nums">
                    {formatBytes(latestData.contract_code_bytes)}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span
                      className={clsx(
                        'rounded-sm px-1.5 py-0.5 text-xs font-medium tabular-nums',
                        delta.contractCodes.bytes.delta >= 0
                          ? 'bg-warning-10 text-warning'
                          : 'bg-success-10 text-success'
                      )}
                    >
                      {formatDeltaBytes(delta.contractCodes.bytes.delta)}
                    </span>
                    {showPercentChange && (
                      <span
                        className={clsx(
                          'text-xs font-medium tabular-nums',
                          delta.contractCodes.bytes.delta >= 0 ? 'text-warning' : 'text-success'
                        )}
                      >
                        {delta.contractCodes.bytes.percentChange >= 0 ? '+' : ''}
                        {delta.contractCodes.bytes.percentChange.toFixed(3)}%
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-sm text-muted tabular-nums">
                    Unique Bytecodes: {latestData.contract_codes.toLocaleString()}
                  </p>
                </Card>
              </div>
            </div>
          </section>

          {/* Main Chart */}
          <PopoutCard
            title="Historical State Growth"
            subtitle="Daily snapshot of Ethereum state components (stacked)"
            downloadFilename="state-growth-historical"
          >
            {({ inModal }) => (
              <MultiLineChart
                series={chartData.series}
                xAxis={{
                  type: 'category',
                  labels: chartData.labels,
                  name: 'Date',
                }}
                yAxis={{
                  name: 'Size (GiB)',
                  min: 0,
                }}
                height={inModal ? 600 : 480}
                showLegend={true}
                enableDataZoom={true}
                tooltipFormatter={tooltipFormatter}
              />
            )}
          </PopoutCard>

          {/* Token storage share: ERC20 / ERC721 / Others as a share of total storage slots */}
          <TokenStorageShareCard data={data} />
        </div>
      )}

      {!isLoading && stateGas.span && (
        <div className={clsx(chartData && 'mt-10')}>
          {data?.length === 0 && (
            <p className="mb-6 text-sm text-muted">
              State size isn&apos;t measured on {currentNetwork?.display_name} yet.
            </p>
          )}
          <StateGasSection
            span={stateGas.span}
            grain={stateGas.grain}
            window={stateGasWindow}
            onWindowChange={t => navigate({ search: prev => ({ ...prev, t }), replace: true, resetScroll: false })}
          />
        </div>
      )}
    </Container>
  );
}
