import { type JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import { GlamsterdamNotice } from '@/components/Ethereum/GlamsterdamNotice';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useGlamsterdam } from '@/hooks/useGlamsterdam';
import { useThemeColors } from '@/hooks/useThemeColors';
import { formatDayLabel } from '@/utils/time';
import { getDataVizColors } from '@/utils';
import { glamsterdamSpan, percentOf, spanDays, spanLabel, type GlamsterdamWindow } from '@/utils/glamsterdam';
import { GLAMSTERDAM_WINDOW_OPTIONS } from '@/utils/glamsterdam-search';

import { GasDimensionsSkeleton } from './components/GasDimensionsSkeleton';
import { StateBuyersTable } from './components/StateBuyersTable';
import { GAS_DIMENSION_TABLES } from './constants';
import { useGasDimensionDays } from './hooks/useGasDimensionDays';
import { useStateBuyers } from './hooks/useStateBuyers';
import {
  measuredGrowthGib,
  pricedGrowthGib,
  splitBlocks,
  targetGrowthGib,
  utilisationPercent,
} from './utils/gas-dimensions';

/**
 * EIP-8037's two gas dimensions since Glamsterdam: execution and state gas against their targets, how often state
 * sets a block's gas used, the state growth state gas paid for against the growth EIP-8037 prices for at the day's gas
 * limit, and who paid the most state gas on the latest day.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate();
  const search = useSearch({ from: '/ethereum/execution/gas-dimensions' });
  const window: GlamsterdamWindow = search.t ?? '30d';

  const themeColors = useThemeColors();
  const { CHART_CATEGORICAL_COLORS: palette } = getDataVizColors();
  const { network, activation, status, nowMs } = useGlamsterdam(GAS_DIMENSION_TABLES);

  const span = activation && status === 'ready' ? glamsterdamSpan(window, activation, nowMs) : null;
  const { dimensions, gasUsed, stateSizes, isLoading, error } = useGasDimensionDays(span);
  const latestDay = dimensions.at(-1)?.day_start_date ?? null;
  const buyers = useStateBuyers(latestDay);

  const days = span ? spanDays(span) : [];
  const labels = days.map(formatDayLabel);
  const byDay = new Map(dimensions.map(d => [d.day_start_date ?? '', d]));
  const series = (f: (row: (typeof dimensions)[number] | undefined) => number | null): (number | null)[] =>
    days.map(day => f(byDay.get(day)));
  const blocksByDay = new Map(gasUsed.map(g => [g.day_start_date ?? '', g.block_count]));
  const measured = measuredGrowthGib(stateSizes, days);
  const hasMeasured = measured.some(v => v !== null);
  const sparse = dimensions.length < 2;
  const execution = palette[0];
  const state = palette[1];

  return (
    <Container>
      <Header
        title="Gas Dimensions"
        description="Execution gas and state gas since EIP-8037 metered them apart, against their targets"
      />

      <SegmentedControl
        options={GLAMSTERDAM_WINDOW_OPTIONS}
        value={window}
        onChange={value =>
          navigate({
            to: '/ethereum/execution/gas-dimensions',
            search: { t: value },
            replace: true,
            resetScroll: false,
          })
        }
        ariaLabel="Time range"
        className="mb-6"
      />

      <GlamsterdamNotice
        status={status}
        networkName={network?.display_name ?? ''}
        activation={activation}
        unscheduled="Blocks meter execution and state gas apart from the Glamsterdam fork on."
        pending={{
          title: 'No gas split yet',
          description: `Lab has no execution and state gas split for ${network?.display_name} yet.`,
        }}
      />
      {error && <Alert variant="error" title="Could not load gas dimensions" description={error.message} />}
      {!error && (status === 'loading' || (status === 'ready' && isLoading)) && <GasDimensionsSkeleton />}
      {!error && span && !isLoading && dimensions.length === 0 && (
        <Alert
          variant="info"
          title="No gas split in this range"
          description={`Lab has no execution and state gas split for ${spanLabel(span)} yet.`}
        />
      )}

      {!error && span && !isLoading && dimensions.length > 0 && (
        <div className="flex flex-col gap-4">
          <PopoutCard
            title="Gas against target"
            subtitle="Each dimension's gas per block as a share of its target, half the gas limit"
            anchorId="gas-against-target"
            modalSize="full"
          >
            {({ inModal }) => (
              <MultiLineChart
                series={[
                  {
                    name: 'Execution',
                    data: series(r => utilisationPercent(r?.avg_execution_target_utilisation)),
                    color: execution,
                    showSymbol: sparse,
                  },
                  {
                    name: 'Execution P95',
                    data: series(r => utilisationPercent(r?.p95_execution_target_utilisation)),
                    color: execution,
                    lineStyle: 'dashed',
                    showSymbol: sparse,
                  },
                  {
                    name: 'State',
                    data: series(r => utilisationPercent(r?.avg_state_target_utilisation)),
                    color: state,
                    showSymbol: sparse,
                  },
                  {
                    name: 'State P95',
                    data: series(r => utilisationPercent(r?.p95_state_target_utilisation)),
                    color: state,
                    lineStyle: 'dashed',
                    showSymbol: sparse,
                  },
                  {
                    name: 'Target',
                    data: days.map(() => 100),
                    color: themeColors.foreground,
                    lineStyle: 'dotted',
                    showSymbol: false,
                  },
                ]}
                xAxis={{ type: 'category', labels }}
                yAxis={{ name: 'Of target', min: 0, formatter: v => `${v}%` }}
                height={inModal ? 600 : 340}
                showLegend
                legendPosition="top"
                enableDataZoom
                syncGroup={inModal ? undefined : 'gas-dimensions'}
              />
            )}
          </PopoutCard>

          <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
            <PopoutCard
              title="Blocks bound by state"
              subtitle="Of blocks with a gas split: those whose state gas set their gas used, and those the split can't fully account for. No split is a share of all blocks"
              anchorId="state-bound"
              modalSize="full"
            >
              {({ inModal }) => (
                <MultiLineChart
                  series={[
                    {
                      name: 'Bound by state',
                      data: series(r => percentOf(r?.state_bottleneck_block_count, splitBlocks(r))),
                      color: state,
                      seriesType: 'bar',
                    },
                    {
                      name: 'Split incomplete',
                      data: series(r => percentOf(r?.incomplete_split_block_count, splitBlocks(r))),
                      color: themeColors.muted,
                      showSymbol: sparse,
                    },
                    {
                      name: 'No split',
                      data: series(r => percentOf(r?.no_split_block_count, r?.block_count)),
                      color: themeColors.foreground,
                      lineStyle: 'dotted',
                      showSymbol: sparse,
                    },
                    {
                      name: 'Gas used mismatch',
                      data: series(r => percentOf(r?.unreconciled_block_count, splitBlocks(r))),
                      color: themeColors.danger,
                      showSymbol: sparse,
                    },
                  ]}
                  xAxis={{ type: 'category', labels }}
                  yAxis={{ name: 'Share of blocks', min: 0, formatter: v => `${v}%` }}
                  height={inModal ? 600 : 300}
                  showLegend
                  legendPosition="top"
                  enableDataZoom
                  syncGroup={inModal ? undefined : 'gas-dimensions'}
                />
              )}
            </PopoutCard>

            <PopoutCard
              title="State growth"
              subtitle={
                hasMeasured
                  ? "New state each day's state gas paid for and the measured change in account, storage and code bytes, at a year's pace, against the growth EIP-8037 prices for with state gas at target. EIP-8037 sets 120 GiB a year at a 150M gas limit"
                  : "New state each day's state gas paid for, at a year's pace, against the growth EIP-8037 prices for with state gas at target. EIP-8037 sets 120 GiB a year at a 150M gas limit"
              }
              anchorId="state-growth"
              modalSize="full"
            >
              {({ inModal }) => (
                <MultiLineChart
                  series={[
                    {
                      name: 'Paid for',
                      data: days.map(day => pricedGrowthGib(byDay.get(day), blocksByDay.get(day) ?? 0)),
                      color: state,
                      seriesType: 'bar',
                    },
                    ...(hasMeasured
                      ? [{ name: 'Measured', data: measured, color: palette[2], showSymbol: sparse }]
                      : []),
                    {
                      name: 'Target at the gas limit',
                      data: series(r => targetGrowthGib(r?.avg_gas_limit)),
                      color: themeColors.danger,
                      lineStyle: 'dashed' as const,
                      showSymbol: sparse,
                    },
                  ]}
                  xAxis={{ type: 'category', labels }}
                  yAxis={{ name: 'GiB a year', min: 0 }}
                  height={inModal ? 600 : 300}
                  showLegend
                  legendPosition="top"
                  enableDataZoom
                  syncGroup={inModal ? undefined : 'gas-dimensions'}
                />
              )}
            </PopoutCard>
          </div>

          {latestDay && (
            <StateBuyersTable
              day={latestDay}
              buyers={buyers.buyers}
              isLoading={buyers.isLoading}
              error={buyers.error}
            />
          )}
        </div>
      )}
    </Container>
  );
}
