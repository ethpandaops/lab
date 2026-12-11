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
import { getDataVizColors } from '@/utils';
import {
  bucketLabel,
  percentOf,
  rowBucket,
  spanBuckets,
  spanLabel,
  tracedDays,
  type GlamsterdamWindow,
} from '@/utils/glamsterdam';
import { GLAMSTERDAM_GRAIN_OPTIONS, GLAMSTERDAM_WINDOW_OPTIONS } from '@/utils/glamsterdam-search';

import { GasDimensionsSkeleton } from './components/GasDimensionsSkeleton';
import { StateBuyersTable } from './components/StateBuyersTable';
import { GAS_DIMENSION_TABLES } from './constants';
import { useGasDimensionDays } from './hooks/useGasDimensionDays';
import { useStateBuyers } from './hooks/useStateBuyers';
import {
  gasUsedPercent,
  measuredGrowthGib,
  pricedGrowthGib,
  splitBlocks,
  splitGaps,
  splitGapsSentence,
  splitGapsTitle,
  DESIGN_TARGET_GIB,
  targetGrowthGib,
  utilisationPercent,
} from './utils/gas-dimensions';

/**
 * EIP-8037's two gas dimensions since Glamsterdam: execution and state gas against the one gas target, how often
 * state sets a block's gas used, the state growth state gas paid for against EIP-8037's design target and what its price lets through at the
 * day's gas limit, and who paid the most state gas on the latest day.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate({ from: '/ethereum/execution/gas-dimensions' });
  const search = useSearch({ from: '/ethereum/execution/gas-dimensions' });
  const window: GlamsterdamWindow = search.t ?? '30d';

  const themeColors = useThemeColors();
  const { CHART_CATEGORICAL_COLORS: palette } = getDataVizColors();
  const { network, activation, grain, hourly, status, span } = useGlamsterdam(GAS_DIMENSION_TABLES, window, search.g);

  const { dimensions, stateSizes, isLoading, error } = useGasDimensionDays(span);
  const latestRow = dimensions.at(-1);
  const latestDay = latestRow ? rowBucket(latestRow).slice(0, 10) : null;
  const buyers = useStateBuyers(latestDay);

  const byDay = new Map(dimensions.map(d => [rowBucket(d), d]));
  const days = tracedDays(
    span ? spanBuckets(span) : [],
    new Map(dimensions.map(d => [rowBucket(d), d.block_count ?? 0]))
  );
  const labels = days.map(bucketLabel);
  const period = grain === 'hour' ? 'hour' : 'day';
  const series = (f: (row: (typeof dimensions)[number] | undefined) => number | null): (number | null)[] =>
    days.map(day => f(byDay.get(day)));
  const measured = grain === 'day' ? measuredGrowthGib(stateSizes, days) : days.map(() => null);
  const hasMeasured = measured.some(v => v !== null);
  const gapCounts = splitGaps(days.map(day => byDay.get(day)));
  const gaps = splitGapsSentence(gapCounts);
  const gapCount = gapCounts.noSplit + gapCounts.incomplete + gapCounts.unreconciled;
  const sparse = days.length < 2;
  const execution = palette[0];
  const state = palette[1];
  const networkName = network?.display_name ?? '';

  return (
    <Container>
      <Header
        title="Gas Dimensions"
        description="Execution gas and state gas since EIP-8037 metered them apart, against the block's one gas target"
      />

      {(status === 'ready' || (hourly && status !== 'loading')) && (
        <div className="mb-6 flex flex-wrap gap-3">
          <SegmentedControl
            options={GLAMSTERDAM_WINDOW_OPTIONS}
            value={window}
            onChange={value =>
              navigate({
                to: '/ethereum/execution/gas-dimensions',
                search: prev => ({ ...prev, t: value }),
                replace: true,
                resetScroll: false,
              })
            }
            ariaLabel="Time range"
          />
          {hourly && (
            <SegmentedControl
              options={GLAMSTERDAM_GRAIN_OPTIONS}
              value={grain}
              onChange={value =>
                navigate({
                  to: '/ethereum/execution/gas-dimensions',
                  search: prev => ({ ...prev, g: value }),
                  replace: true,
                  resetScroll: false,
                })
              }
              ariaLabel="Rows per day or hour"
            />
          )}
        </div>
      )}

      <GlamsterdamNotice
        status={status}
        networkName={networkName}
        activation={activation}
        grain={grain}
        unscheduled="Blocks meter execution and state gas apart from the Glamsterdam fork on."
        pending={{
          title: 'No gas split yet',
          description: `Lab has no execution and state gas split for ${networkName} yet.`,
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
          {gaps && <Alert variant="warning" title={splitGapsTitle(gapCount)} description={gaps} />}

          <PopoutCard
            title="Gas per block against the target"
            subtitle="Execution and state gas per block as a share of the gas target, half the gas limit"
            modalDescription={`EIP-8037 meters execution gas and state gas apart, and bounds each by the gas limit. A block's gas used is the larger of the two, and the base fee moves on gas used against the one gas target. P95 is the ${period}'s 95th percentile block.`}
            anchorId="gas-against-target"
            modalSize="full"
          >
            {({ inModal }) => (
              <MultiLineChart
                series={[
                  {
                    name: 'Gas used',
                    data: series(gasUsedPercent),
                    color: themeColors.foreground,
                    lineWidth: 3,
                    showSymbol: sparse,
                  },
                  {
                    name: 'Execution',
                    data: series(r => utilisationPercent(r?.avg_execution_target_utilisation)),
                    color: execution,
                    group: 'Average',
                    showSymbol: sparse,
                  },
                  {
                    name: 'State',
                    data: series(r => utilisationPercent(r?.avg_state_target_utilisation)),
                    color: state,
                    group: 'Average',
                    showSymbol: sparse,
                  },
                  {
                    name: 'Execution P95',
                    data: series(r => utilisationPercent(r?.p95_execution_target_utilisation)),
                    color: execution,
                    lineStyle: 'dashed',
                    group: 'P95',
                    showSymbol: sparse,
                  },
                  {
                    name: 'State P95',
                    data: series(r => utilisationPercent(r?.p95_state_target_utilisation)),
                    color: state,
                    lineStyle: 'dashed',
                    group: 'P95',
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
                yAxis={{ name: '% of target', min: 0, formatter: v => `${v}%` }}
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
              title="Blocks where state gas set gas used"
              subtitle={`Share of each ${period}'s blocks whose state gas exceeded their execution gas, whether or not the block was full`}
              modalDescription="Counts the blocks with a gas split. A block's gas used is the larger of its execution and state gas, so in these blocks state gas is what the base fee followed."
              anchorId="state-bound"
              modalSize="full"
            >
              {({ inModal }) => (
                <MultiLineChart
                  series={[
                    {
                      name: 'State gas set gas used',
                      data: series(r => percentOf(r?.state_bottleneck_block_count, splitBlocks(r))),
                      color: state,
                      seriesType: 'bar',
                    },
                  ]}
                  xAxis={{ type: 'category', labels }}
                  yAxis={{ name: '% of blocks', min: 0, formatter: v => `${v}%` }}
                  height={inModal ? 600 : 300}
                  enableDataZoom
                  syncGroup={inModal ? undefined : 'gas-dimensions'}
                />
              )}
            </PopoutCard>

            <PopoutCard
              title="State growth"
              subtitle={`New state each ${period}'s state gas paid for, at a year's pace, against EIP-8037's 120 GiB a year design target`}
              modalDescription={`EIP-8037 prices new state at 1,530 gas a byte, derived so that state gas at the gas target grows the state 120 GiB a year at a 150M gas limit, its design target. At a higher gas limit the same price lets more through: state gas at the gas target buys 160 GiB a year at 200M, assuming a block every slot.${
                hasMeasured ? " Measured is the day's change in account, storage and code bytes, at a year's pace." : ''
              }`}
              anchorId="state-growth"
              modalSize="full"
            >
              {({ inModal }) => (
                <>
                  <MultiLineChart
                    series={[
                      {
                        name: 'Paid for',
                        data: series(r => pricedGrowthGib(r)),
                        color: state,
                        seriesType: 'bar',
                      },
                      ...(hasMeasured
                        ? [{ name: 'Measured', data: measured, color: palette[2], showSymbol: sparse }]
                        : []),
                      {
                        name: 'Design target',
                        data: days.map(() => DESIGN_TARGET_GIB),
                        color: themeColors.foreground,
                        lineStyle: 'dotted' as const,
                        showSymbol: false,
                      },
                      {
                        name: 'State gas at the gas target',
                        data: series(r => targetGrowthGib(r?.avg_gas_limit)),
                        color: themeColors.muted,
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
                  {!hasMeasured && grain === 'day' && (
                    <p className="mt-2 text-xs/5 text-muted">
                      Lab doesn&apos;t measure state size on {networkName} yet, so only the paid-for growth shows.
                    </p>
                  )}
                </>
              )}
            </PopoutCard>
          </div>

          {latestDay && (
            <StateBuyersTable
              day={latestDay}
              dayStateGas={grain === 'day' ? byDay.get(latestDay)?.state_gas_used : undefined}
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
