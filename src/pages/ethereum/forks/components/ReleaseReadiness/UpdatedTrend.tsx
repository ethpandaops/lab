import type { JSX } from 'react';
import { MultiLineChart } from '@/components/Charts/MultiLine';
import { useThemeColors } from '@/hooks/useThemeColors';
import {
  totalCount,
  type ReleaseReadinessSummary,
  type ReleaseState,
} from '@/pages/ethereum/forks/utils/required-releases';
import { formatDay } from './format';
import { STATES } from './states';
import type { ReadinessView } from './ReleaseReadiness.types';

const DAY = 86400;

/**
 * The updated share against half, from about when the first stake updated to activation. The other two states show on
 * hover.
 */
export function UpdatedTrend({
  trend,
  activatesAt,
  view,
}: {
  trend: ReleaseReadinessSummary['trend'];
  activatesAt: number;
  view: ReadinessView;
}): JSX.Element {
  const colors = useThemeColors();
  const firstUpdate = trend.find(({ counts }) => counts.updated > 0)?.time ?? 0;
  const lead = view === 'blocks' ? DAY : 0;
  const points = trend.filter(({ time }) => time >= firstUpdate - lead);
  const start = points[0]?.time ?? 0;
  const percent = ({ counts }: (typeof points)[number], state: ReleaseState): number =>
    (counts[state] / totalCount(counts)) * 100;
  const peak = Math.max(...points.map(point => percent(point, 'updated')));
  const byTime = new Map(points.map(point => [point.time, point]));

  const tooltip = (params: unknown): string => {
    const [first] = params as Array<{ value: [number, number] }>;
    const point = first && byTime.get(first.value[0]);
    if (!point) return '';
    const heading =
      view === 'nodes'
        ? formatDay(point.time)
        : `24 hours to ${formatDay(point.time)}, ${new Date(point.time * 1000).toISOString().slice(11, 16)} UTC`;
    const rows = STATES.map(
      ({ state, label }) =>
        `<div style="display: flex; gap: 16px; justify-content: space-between;"><span>${label}</span><strong>${percent(point, state).toFixed(1)}%</strong></div>`
    );
    return `<div style="margin-bottom: 4px; font-weight: 600;">${heading}</div>${rows.join('')}`;
  };

  return (
    <div className="h-40 lg:h-53">
      <MultiLineChart
        series={[
          {
            name: 'Updated',
            data: points.map((point): [number, number] => [point.time, percent(point, 'updated')]),
            color: colors.success,
            showArea: true,
            lineWidth: 2.5,
            showSymbol: view === 'nodes',
            symbolSize: 6,
          },
          {
            name: 'Half of stake',
            data: [
              [start, 50],
              [activatesAt, 50],
            ],
            color: colors.foreground,
            lineStyle: 'dashed',
            showSymbol: false,
          },
        ]}
        xAxis={{ type: 'time', min: start, max: activatesAt }}
        yAxis={{
          min: 0,
          max: peak > 55 ? 100 : 60,
          minInterval: peak > 55 ? 25 : undefined,
          formatter: value => `${value}%`,
        }}
        tooltipFormatter={tooltip}
        grid={{ left: 36, right: 12, top: 10, bottom: 22 }}
        height="100%"
      />
    </div>
  );
}
