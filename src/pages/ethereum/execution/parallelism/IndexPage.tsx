import { type JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { createForkMarkLines, MultiLineChart } from '@/components/Charts/MultiLine';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useForks } from '@/hooks/useForks';
import { useGlamsterdam } from '@/hooks/useGlamsterdam';
import { useThemeColors } from '@/hooks/useThemeColors';
import { formatDayLabel } from '@/pages/ethereum/validators/utils/overview';
import { getDataVizColors } from '@/utils';
import { GLAMSTERDAM_WINDOW_OPTIONS, glamsterdamSpan, spanDays, type GlamsterdamWindow } from '@/utils/glamsterdam';

import { ParallelismSkeleton } from './components/ParallelismSkeleton';
import { SerialBlocksTable } from './components/SerialBlocksTable';
import { PARALLELISM_TABLES } from './constants';
import { useAccessListDays } from './hooks/useAccessListDays';
import { useSerialBlocks } from './hooks/useSerialBlocks';
import { sharePercent, speedupCeiling } from './utils/parallelism';

/**
 * How parallel Glamsterdam's blocks are, read from their EIP-7928 block access lists: the share of transactions
 * that write nothing an earlier one wrote, the largest transaction's share of gas that caps any speedup, access list
 * size against its item cap, and the latest day's most serial blocks.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate();
  const search = useSearch({ from: '/ethereum/execution/parallelism' });
  const window: GlamsterdamWindow = search.t ?? '30d';

  const themeColors = useThemeColors();
  const { CHART_CATEGORICAL_COLORS: palette } = getDataVizColors();
  const { allForks } = useForks();
  const { network, activation, status } = useGlamsterdam(PARALLELISM_TABLES);

  const span = activation && status === 'ready' ? glamsterdamSpan(window, activation) : null;
  const { days: rows, isLoading, error } = useAccessListDays(span);
  const latestDay = rows.at(-1)?.day_start_date ?? null;
  const serial = useSerialBlocks(latestDay);

  const days = span ? spanDays(span) : [];
  const labels = days.map(formatDayLabel);
  const byDay = new Map(rows.map(r => [r.day_start_date ?? '', r]));
  const series = (f: (row: (typeof rows)[number] | undefined) => number | null): (number | null)[] =>
    days.map(day => f(byDay.get(day)));
  const markLines =
    network && window === 'all'
      ? createForkMarkLines({ forks: allForks, labels, genesisTime: network.genesis_time, includeForks: ['gloas'] })
      : [];

  return (
    <Container>
      <Header
        title="Parallelism"
        description="How much of each block could run in parallel, from the block access lists Glamsterdam added"
      />

      <SegmentedControl
        options={GLAMSTERDAM_WINDOW_OPTIONS}
        value={window}
        onChange={value =>
          navigate({ to: '/ethereum/execution/parallelism', search: { t: value }, replace: true, resetScroll: false })
        }
        ariaLabel="Time range"
        className="mb-6"
      />

      {status === 'unscheduled' && (
        <Alert
          variant="info"
          title={`Glamsterdam isn't scheduled on ${network?.display_name}`}
          description="Blocks carry access lists from the Glamsterdam fork on."
        />
      )}
      {status === 'pending' && (
        <Alert
          variant="info"
          title="No block access lists yet"
          description={`Lab has no block access lists for ${network?.display_name} yet.`}
        />
      )}
      {error && <Alert variant="error" title="Could not load block access lists" description={error.message} />}
      {!error && (status === 'loading' || (status === 'ready' && isLoading)) && <ParallelismSkeleton />}

      {!error && status === 'ready' && !isLoading && (
        <div className="flex flex-col gap-4">
          <PopoutCard
            title="Conflict-free transactions"
            subtitle="Share of a block's transactions that write no key an earlier transaction wrote, and the median when a sender's own nonce and balance writes are left out; reads aren't counted, so these are upper bounds"
            anchorId="conflict-free"
            modalSize="full"
          >
            {({ inModal }) => (
              <MultiLineChart
                series={[
                  {
                    name: 'Average',
                    data: series(r => sharePercent(r?.avg_independent_transaction_share)),
                    color: palette[0],
                    showSymbol: false,
                  },
                  {
                    name: 'Median',
                    data: series(r => sharePercent(r?.p50_independent_transaction_share)),
                    color: palette[1],
                    showSymbol: false,
                  },
                  {
                    name: 'Median across senders',
                    data: series(r => sharePercent(r?.p50_cross_sender_independent_transaction_share)),
                    color: palette[1],
                    lineStyle: 'dotted',
                    showSymbol: false,
                  },
                  {
                    name: 'P5',
                    data: series(r => sharePercent(r?.p05_independent_transaction_share)),
                    color: palette[2],
                    lineStyle: 'dashed',
                    showSymbol: false,
                  },
                ]}
                xAxis={{ type: 'category', labels }}
                yAxis={{ name: 'Of transactions', min: 0, max: 100, formatter: v => `${v}%` }}
                height={inModal ? 600 : 340}
                showLegend
                legendPosition="top"
                enableDataZoom
                markLines={markLines}
                syncGroup={inModal ? undefined : 'parallelism'}
              />
            )}
          </PopoutCard>

          <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
            <PopoutCard
              title="Largest transaction"
              subtitle="Its share of the block's gas, and the speedup it leaves at the median"
              anchorId="critical-path"
              modalSize="full"
            >
              {({ inModal }) => (
                <MultiLineChart
                  series={[
                    {
                      name: 'Median share',
                      data: series(r => sharePercent(r?.p50_critical_path_share)),
                      color: palette[0],
                      showSymbol: false,
                    },
                    {
                      name: 'P95 share',
                      data: series(r => sharePercent(r?.p95_critical_path_share)),
                      color: palette[0],
                      lineStyle: 'dashed',
                      showSymbol: false,
                    },
                    {
                      name: 'Speedup ceiling',
                      data: series(r => speedupCeiling(r?.p50_critical_path_share)),
                      color: themeColors.foreground,
                      yAxisIndex: 1,
                      showSymbol: false,
                    },
                  ]}
                  xAxis={{ type: 'category', labels }}
                  yAxis={{ name: 'Of block gas', min: 0, formatter: v => `${v}%` }}
                  secondaryYAxis={{ name: 'Speedup', min: 0, formatter: v => `${v}×` }}
                  height={inModal ? 600 : 300}
                  showLegend
                  legendPosition="top"
                  enableDataZoom
                  markLines={markLines}
                  syncGroup={inModal ? undefined : 'parallelism'}
                />
              )}
            </PopoutCard>

            <PopoutCard
              title="Access list size"
              subtitle="Addresses plus storage keys per block, against a cap of the gas limit ÷ 2,000"
              anchorId="access-list-size"
              modalSize="full"
            >
              {({ inModal }) => (
                <MultiLineChart
                  series={[
                    {
                      name: 'Median',
                      data: series(r => r?.p50_bal_items ?? null),
                      color: palette[1],
                      showSymbol: false,
                    },
                    {
                      name: 'P95',
                      data: series(r => r?.p95_bal_items ?? null),
                      color: palette[1],
                      lineStyle: 'dashed',
                      showSymbol: false,
                    },
                    {
                      name: 'Largest',
                      data: series(r => r?.max_bal_items ?? null),
                      color: palette[2],
                      showSymbol: false,
                    },
                  ]}
                  xAxis={{ type: 'category', labels }}
                  yAxis={{ name: 'Items', min: 0 }}
                  height={inModal ? 600 : 300}
                  showLegend
                  legendPosition="top"
                  enableDataZoom
                  markLines={markLines}
                  syncGroup={inModal ? undefined : 'parallelism'}
                />
              )}
            </PopoutCard>
          </div>

          {latestDay && <SerialBlocksTable day={latestDay} blocks={serial.blocks} isLoading={serial.isLoading} />}
        </div>
      )}
    </Container>
  );
}
