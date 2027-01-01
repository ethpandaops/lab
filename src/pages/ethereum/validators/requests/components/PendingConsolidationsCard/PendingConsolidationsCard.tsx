import type { JSX } from 'react';

import { createForkMarkLines, MultiLineChart } from '@/components/Charts/MultiLine';
import { Alert } from '@/components/Feedback/Alert';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useForks } from '@/hooks/useForks';
import { useNetwork } from '@/hooks/useNetwork';
import { useThemeColors } from '@/hooks/useThemeColors';
import {
  useConsolidationHistory,
  type ConsolidationDay,
} from '@/pages/ethereum/validators/hooks/useConsolidationHistory';
import { getDataVizColors } from '@/utils';
import { slotToEpoch, timestampToSlot } from '@/utils/beacon';
import { formatDayLabel } from '@/utils/time';

const HOURS_PER_EPOCH = 384 / 3_600;

const waitHours = (epochs: number | null | undefined): number | null =>
  epochs === null || epochs === undefined ? null : Number((epochs * HOURS_PER_EPOCH).toFixed(1));

/** The consolidation queue over `days`, consecutive UTC dates oldest first: the ETH in it and how long it takes */
export function PendingConsolidationsCard({ title, days }: { title: string; days: string[] }): JSX.Element | null {
  const { CHART_CATEGORICAL_COLORS: palette } = getDataVizColors();
  const themeColors = useThemeColors();
  const { currentNetwork } = useNetwork();
  const { allForks } = useForks();
  const genesisTime = currentNetwork?.genesis_time;
  const first = days[0];
  const history = useConsolidationHistory(
    first && genesisTime !== undefined
      ? Math.max(0, slotToEpoch(timestampToSlot(Date.parse(`${first}T00:00:00Z`) / 1000, genesisTime)))
      : undefined
  );

  if (history.error) {
    return <Alert variant="error" title="Could not load the consolidation queue" description={history.error.message} />;
  }
  if (history.isLoading) return <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />;

  const byDay = new Map(history.days.map(d => [d.day, d]));
  const series = (value: (day: ConsolidationDay) => number | null): (number | null)[] =>
    days.map(day => {
      const row = byDay.get(day);
      return row ? value(row) : null;
    });
  const labels = days.map(formatDayLabel);

  return (
    <PopoutCard title={title} anchorId="queue" modalSize="full">
      {({ inModal }) => (
        <MultiLineChart
          series={[
            {
              name: 'Queued ETH',
              data: series(d => (d.pendingEth === null ? null : Math.round(d.pendingEth))),
              color: palette[1],
              showArea: true,
              areaOpacity: 0.3,
              showSymbol: false,
            },
            {
              name: 'Median wait',
              data: series(d => waitHours(d.waitEpochsP50)),
              color: themeColors.foreground,
              yAxisIndex: 1,
              showSymbol: false,
            },
            {
              name: 'Longest wait',
              data: series(d => waitHours(d.waitEpochsMax)),
              color: themeColors.warning,
              yAxisIndex: 1,
              showSymbol: false,
              lineStyle: 'dashed',
            },
          ]}
          xAxis={{ type: 'category', labels }}
          yAxis={{ name: 'Queued ETH', min: 0 }}
          secondaryYAxis={{ name: 'Wait (hours)', min: 0 }}
          height={inModal ? 600 : 300}
          showLegend
          legendPosition="top"
          enableDataZoom
          markLines={genesisTime === undefined ? [] : createForkMarkLines({ forks: allForks, labels, genesisTime })}
        />
      )}
    </PopoutCard>
  );
}
