import { useState, type JSX } from 'react';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { formatDayLabel } from '@/pages/ethereum/validators/utils/overview';
import { getDataVizColors } from '@/utils';

import { useEntityStakeDays } from '@/pages/ethereum/entities/hooks';
import type { EntityGroup } from '@/pages/ethereum/entities/constants';

export interface EntityStakeChartProps {
  /** The organisation, or the operator organisation when `group` is operator */
  entity: string;
  group?: EntityGroup;
  /** Days the window spans; null for its whole history */
  windowDays: number | null;
  /** The window as text, e.g. "last 30 days" */
  window: string;
}

type Measure = 'stake' | 'validators';

/** The entity's active stake, or active validators, on each day of the window */
export function EntityStakeChart({ entity, group = 'entity', windowDays, window }: EntityStakeChartProps): JSX.Element {
  const { CHART_CATEGORICAL_COLORS } = getDataVizColors();
  const { days, isLoading, error } = useEntityStakeDays(entity, windowDays, group);
  const [measure, setMeasure] = useState<Measure>('stake');
  return (
    <PopoutCard
      title={measure === 'stake' ? 'Stake' : 'Active validators'}
      subtitle={`${measure === 'stake' ? 'Active effective balance' : 'Active validators'}, daily snapshots at the end of each UTC day, ${window}`}
      anchorId="entity-stake-chart"
      modalSize="full"
      headerActions={
        <SegmentedControl
          options={[
            { value: 'stake', label: 'ETH' },
            { value: 'validators', label: 'Validators' },
          ]}
          value={measure}
          onChange={setMeasure}
          ariaLabel="Measure"
        />
      }
    >
      {({ inModal }) =>
        error ? (
          <Alert variant="error" title="Could not load stake" description={error.message} />
        ) : isLoading ? (
          <LoadingContainer className="h-90 w-full rounded-sm" />
        ) : days.length === 0 ? (
          <Alert variant="info" description="No active stake in this window." />
        ) : (
          <MultiLineChart
            series={[
              {
                name: measure === 'stake' ? 'Stake' : 'Validators',
                data: days.map(d => (measure === 'stake' ? Math.round(d.stakeEth) : d.validators)),
                color: CHART_CATEGORICAL_COLORS[0],
                showArea: true,
                areaOpacity: 0.15,
                showSymbol: days.length === 1,
              },
            ]}
            xAxis={{ type: 'category', labels: days.map(d => formatDayLabel(d.day)) }}
            yAxis={{ name: measure === 'stake' ? 'ETH' : 'Validators', min: 0 }}
            height={inModal ? 600 : 360}
            enableDataZoom
          />
        )
      }
    </PopoutCard>
  );
}
