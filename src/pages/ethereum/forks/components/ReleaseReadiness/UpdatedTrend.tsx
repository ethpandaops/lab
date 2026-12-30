import type { JSX } from 'react';
import { MultiLineChart } from '@/components/Charts/MultiLine';
import { useThemeColors } from '@/hooks/useThemeColors';
import {
  BLOCK_WINDOW_HOURS,
  totalCount,
  type ReleaseReadinessSummary,
  type ReleaseState,
  type TrendPoint,
} from '@/pages/ethereum/forks/utils/required-releases';
import { formatShare } from '@/utils/number';
import { formatDay } from './format';
import { STATES } from './states';
import type { ReadinessView } from './ReleaseReadiness.types';

const GRID = { left: 36, right: 22, top: 10, bottom: 22 };

/**
 * The updated share against half. For blocks, the last 12 hours at each hour up to now, over each hour alone. For nodes,
 * each day, with room up to activation. The other two states show on hover.
 */
export function UpdatedTrend({
  summary: { trend, hours, latest },
  activatesAt,
  view,
}: {
  summary: ReleaseReadinessSummary;
  activatesAt: number;
  view: ReadinessView;
}): JSX.Element {
  const colors = useThemeColors();
  const start = trend[0]?.time ?? 0;
  const end = view === 'nodes' ? activatesAt : (trend.at(-1)?.time ?? activatesAt);
  const percent = ({ counts }: TrendPoint, state: ReleaseState): number => (counts[state] / totalCount(counts)) * 100;
  const updated = (point: TrendPoint): [number, number] => [point.time, percent(point, 'updated')];
  const peak = Math.max(...[...trend, ...(hours ?? [])].map(point => percent(point, 'updated')));
  const max = peak > 55 ? 100 : 60;
  const byTime = new Map(trend.map(point => [point.time, point]));
  const hourByTime = new Map(hours?.map(point => [point.time, point]));

  const tooltip = (params: unknown): string => {
    const [first] = params as Array<{ value: [number, number] }>;
    const point = first && byTime.get(first.value[0]);
    if (!point) return '';
    const heading =
      view === 'nodes'
        ? formatDay(point.time)
        : `${BLOCK_WINDOW_HOURS} hours to ${formatDay(point.time)}, ${new Date(point.time * 1000).toISOString().slice(11, 16)} UTC`;
    const row = (label: string, share: number): string =>
      `<div style="display: flex; gap: 16px; justify-content: space-between;"><span>${label}</span><strong>${share.toFixed(1)}%</strong></div>`;
    const rows = STATES.map(({ state, label }) => row(label, percent(point, state)));
    const hour = hourByTime.get(point.time);
    if (hour) rows.push(row('Its last hour alone', percent(hour, 'updated')));
    return `<div style="margin-bottom: 4px; font-weight: 600;">${heading}</div>${rows.join('')}`;
  };

  return (
    <div className={view === 'blocks' ? 'relative h-40 lg:h-48' : 'h-40 lg:h-53'}>
      {hours && (
        <div aria-hidden className="absolute" style={GRID}>
          <svg className="size-full overflow-visible">
            {hours.map(point => (
              <circle
                key={point.time}
                cx={`${((point.time - start) / (end - start)) * 100}%`}
                cy={`${(1 - percent(point, 'updated') / max) * 100}%`}
                r={2}
                className="fill-success-40"
              />
            ))}
          </svg>
        </div>
      )}
      <MultiLineChart
        series={[
          {
            name: 'Updated',
            data: trend.map(updated),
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
              [end, 50],
            ],
            color: colors.foreground,
            lineStyle: 'dashed',
            showSymbol: false,
          },
        ]}
        xAxis={{ type: 'time', min: start, max: end, formatter: value => formatDay(Number(value)) }}
        yAxis={{
          min: 0,
          max,
          minInterval: peak > 55 ? 25 : undefined,
          formatter: value => `${value}%`,
        }}
        tooltipFormatter={tooltip}
        grid={GRID}
        endLabels={false}
        height="100%"
      />
      {view === 'blocks' && (
        <span
          className="pointer-events-none absolute -translate-y-full pb-0.5 text-xs/4 text-foreground"
          style={{
            left: GRID.left,
            top: `calc(${GRID.top}px + (100% - ${GRID.top + GRID.bottom}px) * ${1 - 50 / max})`,
          }}
        >
          <span className="font-semibold">Half of stake</span> (can&apos;t tell for{' '}
          {formatShare(latest.unknown / totalCount(latest), 0)})
        </span>
      )}
    </div>
  );
}
