import type { JSX } from 'react';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { InspectSection } from '@/pages/ethereum/validators/components';
import { getDataVizColors } from '@/utils';
import {
  bucketAxis,
  rowBucket,
  spanBuckets,
  spanLabel,
  tracedDays,
  type BucketSpan,
  type GlamsterdamGrain,
  type GlamsterdamWindow,
} from '@/utils/glamsterdam';
import { GLAMSTERDAM_WINDOW_OPTIONS } from '@/utils/glamsterdam-search';
import { StateBuyersTable } from '@/pages/ethereum/execution/state-growth/components/StateBuyersTable';
import { useGasDimensionDays } from '@/pages/ethereum/execution/state-growth/hooks/useGasDimensionDays';
import { useStateBuyers } from '@/pages/ethereum/execution/state-growth/hooks/useStateBuyers';
import {
  DESIGN_TARGET_GIB,
  measuredGrowthGib,
  pricedGrowthGib,
  targetGrowthGib,
  type GasDimensionRow,
} from '@/pages/ethereum/execution/state-growth/utils/state-gas';

/**
 * What state gas has paid for since Glamsterdam metered it (EIP-8037): the state growth it bought against the EIP's
 * design target and what its price lets through at the gas limit, and who paid the most on the latest day.
 */
export function StateGasSection({
  span,
  grain,
  window,
  onWindowChange,
}: {
  span: BucketSpan;
  grain: GlamsterdamGrain;
  window: GlamsterdamWindow;
  onWindowChange: (window: GlamsterdamWindow) => void;
}): JSX.Element {
  const themeColors = useThemeColors();
  const { CHART_CATEGORICAL_COLORS: palette } = getDataVizColors();
  const { dimensions, stateSizes, isLoading, error } = useGasDimensionDays(span);
  const latestRow = dimensions.at(-1);
  const latestDay = latestRow ? rowBucket(latestRow).slice(0, 10) : null;
  const buyers = useStateBuyers(latestDay);

  const byBucket = new Map(dimensions.map(d => [rowBucket(d), d]));
  const buckets = tracedDays(spanBuckets(span), new Map(dimensions.map(d => [rowBucket(d), d.block_count ?? 0])));
  const series = (f: (row: GasDimensionRow | undefined) => number | null): (number | null)[] =>
    buckets.map(bucket => f(byBucket.get(bucket)));
  const measured = grain === 'day' ? measuredGrowthGib(stateSizes, buckets) : [];
  const hasMeasured = measured.some(v => v !== null);
  const sparse = buckets.length < 2;

  return (
    <InspectSection
      title="State gas"
      actions={
        <SegmentedControl
          options={GLAMSTERDAM_WINDOW_OPTIONS}
          value={window}
          onChange={onWindowChange}
          ariaLabel="State gas range"
        />
      }
    >
      {error && <Alert variant="error" title="Could not load state gas" description={error.message} />}
      {!error && isLoading && <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />}
      {!error && !isLoading && dimensions.length === 0 && (
        <Alert variant="info" title={`No state gas recorded for ${spanLabel(span)}`} />
      )}

      {!error && !isLoading && dimensions.length > 0 && (
        <>
          <PopoutCard
            title="Growth paid for"
            subtitle={`New state each ${grain}'s state gas paid for, at a year's pace`}
            modalDescription={`EIP-8037 prices new state at 1,530 gas a byte, derived so that state gas at the gas target grows the state 120 GiB a year at a 150M gas limit, its design target. At a higher gas limit the same price lets more through: state gas at the gas target buys 160 GiB a year at 200M, assuming a block every slot.${
              hasMeasured ? " Measured is the day's change in account, storage and code bytes, at a year's pace." : ''
            }`}
            anchorId="state-growth"
            modalSize="full"
          >
            {({ inModal }) => (
              <MultiLineChart
                series={[
                  {
                    name: 'Paid for',
                    data: series(pricedGrowthGib),
                    color: palette[1],
                    seriesType: grain === 'hour' ? 'line' : 'bar',
                  },
                  ...(hasMeasured ? [{ name: 'Measured', data: measured, color: palette[2], showSymbol: sparse }] : []),
                  {
                    name: 'Design target',
                    data: buckets.map(() => DESIGN_TARGET_GIB),
                    color: themeColors.foreground,
                    lineStyle: 'dotted' as const,
                    showSymbol: false,
                  },
                  {
                    name: 'Allowed at the gas target',
                    data: series(r => targetGrowthGib(r?.avg_gas_limit)),
                    color: themeColors.muted,
                    lineStyle: 'dashed' as const,
                    showSymbol: sparse,
                  },
                ]}
                xAxis={{ type: 'category', ...bucketAxis(buckets) }}
                yAxis={{ name: 'GiB a year', min: 0 }}
                height={inModal ? 600 : 300}
                showLegend
                legendPosition="top"
                enableDataZoom
                endLabels={false}
              />
            )}
          </PopoutCard>

          {latestDay && (
            <StateBuyersTable
              day={latestDay}
              dayStateGas={grain === 'day' ? byBucket.get(latestDay)?.state_gas_used : undefined}
              buyers={buyers.buyers}
              isLoading={buyers.isLoading}
              error={buyers.error}
            />
          )}
        </>
      )}
    </InspectSection>
  );
}
