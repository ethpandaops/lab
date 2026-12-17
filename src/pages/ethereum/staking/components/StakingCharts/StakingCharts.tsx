import type { JSX } from 'react';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import type { SeriesData } from '@/components/Charts/MultiLine/MultiLine.types';
import { useThemeColors } from '@/hooks/useThemeColors';
import { fitAxis } from '@/utils/axis';
import {
  daySeconds,
  protocolColor,
  trailingNetFlow,
  type FlowDay,
  type QueueDay,
} from '@/pages/ethereum/staking/utils/staking';
import { getDataVizColors } from '@/utils';

import type { AprChartProps, FlowsChartProps, NetFlowChartProps, QueueChartProps } from './StakingCharts.types';

const HALF_DAY = 43_200;
const DAY = 86_400;
/** Percentage points the APR axis spans at least, so a steady APR reads as steady */
const MIN_APR_SPAN = 0.5;

const percent = (fraction: number | null | undefined): number | null =>
  fraction === null || fraction === undefined ? null : Number((fraction * 100).toFixed(3));

/** Time axis spanning the days, padded half a day each side so the first and last bars show whole */
function dayAxis(days: string[], bars: boolean): { type: 'time'; min: number; max: number } | null {
  const first = days[0];
  const last = days.at(-1);
  if (!first || !last) return null;
  const pad = bars ? HALF_DAY : 0;
  return { type: 'time', min: daySeconds(first) - pad, max: daySeconds(last) + pad };
}

/**
 * 7-day APR for each protocol, with each rate update's own APR as dots when given. A day's rate is its rate at the end
 * of the day, so the line plots it there, in step with the updates that moved it. The axis fits the lines, so a single
 * update far off the trend runs off the chart instead of flattening it.
 */
export function AprChart({ lines, updates, height }: AprChartProps): JSX.Element | null {
  const dayEnd = (day: string | undefined): number => daySeconds(day ?? '') + DAY;
  const ends = lines.flatMap(l => l.days.map(d => dayEnd(d.day_start_date)));
  if (ends.length === 0) return null;
  const min = Math.min(...ends);
  const max = Math.max(...ends);
  const series: SeriesData[] = lines.map(line => ({
    name: line.name,
    data: line.days.map(d => [dayEnd(d.day_start_date), percent(d.apr_7d)] as [number, number | null]),
    color: protocolColor(line.id),
    showSymbol: false,
  }));
  if (updates?.length) {
    series.push({
      name: 'Per rate update',
      data: updates
        .filter(u => (u.event_date_time ?? 0) >= min && (u.event_date_time ?? 0) <= max)
        .map(u => [u.event_date_time ?? 0, percent(u.apr)] as [number, number | null]),
      color: protocolColor(lines[0]?.id ?? ''),
      lineWidth: 0,
      showSymbol: true,
      symbolSize: 3,
    });
  }
  const values = lines.flatMap(line =>
    line.days.flatMap(d => (d.apr_7d === null || d.apr_7d === undefined ? [] : [d.apr_7d * 100]))
  );
  const axis = fitAxis(Math.min(...values), Math.max(...values), 1, MIN_APR_SPAN);
  return (
    <MultiLineChart
      series={series}
      xAxis={{ type: 'time', min, max }}
      yAxis={{ name: 'APR', min: axis?.min, max: axis?.max, formatter: v => `${v}%` }}
      height={height}
      showLegend={series.length > 1}
      legendPosition="top"
      endLabels={false}
      connectNulls
    />
  );
}

/**
 * Net ETH flow, one line per protocol: each day's, or each day's trailing sum when `trailing`. Not stacked: stETH
 * deposited into ether.fi counts in both Lido's and ether.fi's flows, so a total would count it twice.
 */
export function NetFlowChart({ protocols, trailing, from, height }: NetFlowChartProps): JSX.Element | null {
  const lines = protocols.map(p => ({
    ...p,
    days: (trailing ? trailingNetFlow(p.days) : p.days).filter(d => d.day >= from),
  }));
  const xAxis = dayAxis(lines.flatMap(p => p.days.map(d => d.day)).sort(), false);
  if (!xAxis) return null;
  return (
    <MultiLineChart
      series={lines.map(p => ({
        name: p.name,
        data: p.days.map((d): [number, number | null] => [
          daySeconds(d.day),
          d.net === null ? null : Math.round(d.net),
        ]),
        color: protocolColor(p.id),
        showSymbol: false,
      }))}
      xAxis={xAxis}
      yAxis={{ name: 'ETH' }}
      height={height}
      showLegend
      legendPosition="top"
      endLabels={false}
    />
  );
}

/** One protocol's ETH deposited and paid out per day, with the net flow */
export function FlowsChart({ days, height }: FlowsChartProps): JSX.Element | null {
  const { DATA_COLORS } = getDataVizColors();
  const themeColors = useThemeColors();
  const xAxis = dayAxis(
    days.map(d => d.day),
    true
  );
  if (!xAxis) return null;
  const point = (pick: (d: FlowDay) => number): Array<[number, number]> =>
    days.map(d => [daySeconds(d.day), Math.round(pick(d))]);
  return (
    <MultiLineChart
      series={[
        { name: 'Deposited', data: point(d => d.deposited), color: DATA_COLORS.emerald, seriesType: 'bar', stack: 'f' },
        { name: 'Paid out', data: point(d => -d.paidOut), color: DATA_COLORS.orange, seriesType: 'bar', stack: 'f' },
        { name: 'Net', data: point(d => d.net), color: themeColors.foreground, showSymbol: false },
      ]}
      xAxis={xAxis}
      yAxis={{ name: 'ETH' }}
      height={height}
      showLegend
      legendPosition="top"
      endLabels={false}
    />
  );
}

/** One protocol's withdrawal requests against those finalized per day, in the token */
export function QueueFlowChart({ days, token, height }: QueueChartProps): JSX.Element | null {
  const { DATA_COLORS } = getDataVizColors();
  const xAxis = dayAxis(
    days.map(d => d.day),
    true
  );
  if (!xAxis) return null;
  const point = (pick: (d: QueueDay) => number): Array<[number, number]> =>
    days.map(d => [daySeconds(d.day), Math.round(pick(d))]);
  return (
    <MultiLineChart
      series={[
        { name: 'Requested', data: point(d => d.requestedAmount), color: DATA_COLORS.orange, seriesType: 'bar' },
        { name: 'Finalized', data: point(d => d.finalizedAmount), color: DATA_COLORS.emerald, seriesType: 'bar' },
      ]}
      xAxis={xAxis}
      yAxis={{ name: token, min: 0 }}
      height={height}
      showLegend
      legendPosition="top"
      endLabels={false}
    />
  );
}

/** One protocol's open withdrawal requests at the end of each day, and how long the oldest had waited */
export function QueueOpenChart({ days, token, height }: QueueChartProps): JSX.Element | null {
  const { DATA_COLORS } = getDataVizColors();
  const themeColors = useThemeColors();
  const xAxis = dayAxis(
    days.map(d => d.day),
    false
  );
  if (!xAxis) return null;
  const dayEnd = (day: string): number => daySeconds(day) + DAY;
  return (
    <MultiLineChart
      series={[
        {
          name: 'Open',
          data: days.map(d => [daySeconds(d.day), Math.round(d.openAmount)] as [number, number]),
          color: DATA_COLORS.blue,
          showArea: true,
          areaOpacity: 0.3,
          showSymbol: false,
        },
        {
          name: 'Oldest request',
          data: days.map((d): [number, number | null] => [
            daySeconds(d.day),
            d.oldestOpen === null ? null : Number(((dayEnd(d.day) - d.oldestOpen) / 86_400).toFixed(1)),
          ]),
          color: themeColors.foreground,
          showSymbol: false,
          yAxisIndex: 1,
        },
      ]}
      xAxis={xAxis}
      yAxis={{ name: token, min: 0 }}
      secondaryYAxis={{ name: 'Days', min: 0 }}
      height={height}
      showLegend
      legendPosition="top"
      endLabels={false}
    />
  );
}
