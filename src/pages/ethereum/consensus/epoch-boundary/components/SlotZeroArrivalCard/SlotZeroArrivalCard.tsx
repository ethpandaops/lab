import { type JSX, type ReactNode, useMemo } from 'react';
import clsx from 'clsx';
import { MultiLineChart, formatUtcTime, type MarkLineConfig, type SeriesData } from '@/components/Charts/MultiLine';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { useThemeColors } from '@/hooks/useThemeColors';
import { formatSlot } from '@/utils';
import { CONTROL_CLASS } from '@/pages/ethereum/consensus/epoch-boundary/constants';
import { useSlotZeroArrivals } from '@/pages/ethereum/consensus/epoch-boundary/hooks/useSlotZeroArrivals';
import { arrivalBand, arrivalCounts, arrivedBy } from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

type ArrivalView = 'all' | 'orphaned' | 'daily';

const VIEWS: { value: ArrivalView; label: string }[] = [
  { value: 'all', label: 'All blocks' },
  { value: 'orphaned', label: 'Orphaned' },
  { value: 'daily', label: 'Daily median' },
];

/** Later arrivals sit at the top of the chart */
const CHART_MS = 8000;
const DAY_SECONDS = 86_400;
const ORPHANED = 'Orphaned';

const seconds = (ms: number | null): number | null => (ms === null ? null : ms / 1000);

interface SlotZeroArrivalCardProps {
  /** The window's days, oldest first */
  days: string[];
  /** Keeps the whole days the distribution covers */
  include: (day: string) => boolean;
  /** Names those days when they are not the whole window */
  scope: string | undefined;
  /** Whether the window holds the fork, so the views by day cross it */
  crossesFork: boolean;
  /** When votes are due in the slots the distribution covers, in milliseconds */
  votesDueMs: number;
  /** When Gloas activates, in Unix seconds, if the network schedules it */
  forkTime: number | undefined;
  view: ArrivalView;
  onViewChange: (view: ArrivalView) => void;
  /** The daily medians chart */
  daily: ReactNode;
  /** The shares first seen after votes were due, beside every block's arrival */
  late: ReactNode;
}

/** When slot-0 blocks reach beacon nodes: the orphaned ones against all of them, and slot 0 against slots 2–31 */
export function SlotZeroArrivalCard({
  days,
  include,
  scope,
  crossesFork,
  votesDueMs,
  forkTime,
  view,
  onViewChange,
  daily,
  late,
}: SlotZeroArrivalCardProps): JSX.Element {
  const { data, isLoading, error } = useSlotZeroArrivals(days);

  return (
    <Card title="When slot-0 blocks arrive" subtitle={view === 'all' ? scope : crossesFork && 'Before and since Gloas'}>
      <SegmentedControl
        options={VIEWS}
        value={view}
        onChange={onViewChange}
        ariaLabel="Arrival view"
        className={clsx('mb-4', CONTROL_CLASS)}
      />
      {view === 'daily' ? (
        daily
      ) : error ? (
        <Alert variant="error" title="Could not load block arrivals" description={error.message} />
      ) : isLoading || !data ? (
        <LoadingContainer className="h-82" />
      ) : data.histogram.length === 0 ? (
        <p className="text-sm text-muted">No block arrivals for these days yet.</p>
      ) : view === 'orphaned' ? (
        <OrphanedBlocks days={days} data={data} forkTime={forkTime} />
      ) : (
        <div className="grid gap-6 *:min-w-0 lg:grid-cols-4 lg:gap-8">
          <div className="lg:col-span-3">
            <Distribution data={data} include={include} votesDueMs={votesDueMs} />
          </div>
          {late}
        </div>
      )}
    </Card>
  );
}

type Arrivals = NonNullable<ReturnType<typeof useSlotZeroArrivals>['data']>;

/** Each orphaned slot-0 block, over the middle 80% of that day's slot-0 blocks */
function OrphanedBlocks({
  days,
  data,
  forkTime,
}: {
  days: string[];
  data: Arrivals;
  forkTime: number | undefined;
}): JSX.Element {
  const themeColors = useThemeColors();
  const start = Date.parse(`${days[0]}T00:00:00Z`) / 1000;
  const end = Date.parse(`${days.at(-1)}T00:00:00Z`) / 1000 + DAY_SECONDS;
  const band = useMemo(() => arrivalBand(data.histogram, days), [data, days]);
  const noon = (day: string): number => Date.parse(`${day}T12:00:00Z`) / 1000;
  const forkInView = forkTime !== undefined && forkTime > start && forkTime < end;
  const due: [number, number][] = forkInView
    ? [
        [start, 4],
        [forkTime, 4],
        [forkTime, 3],
        [end, 3],
      ]
    : [
        [start, forkTime !== undefined && forkTime <= start ? 3 : 4],
        [end, forkTime !== undefined && forkTime <= start ? 3 : 4],
      ];
  const tooltip = (params: unknown): string => {
    const { seriesName, dataIndex } = params as { seriesName: string; dataIndex: number };
    const block = seriesName === ORPHANED ? data.orphans[dataIndex] : undefined;
    if (!block) return '';
    return [
      `<strong>${formatUtcTime(block.slot_start_date_time ?? 0)}</strong>`,
      `Slot ${formatSlot(block.slot ?? 0)}, orphaned`,
      `First seen ${((block.first_seen_p50_ms ?? 0) / 1000).toFixed(1)} s into the slot`,
    ].join('<br/>');
  };
  const series: SeriesData[] = [
    {
      name: '_all_base',
      data: band.map((b): [number, number | null] => [noon(b.day), seconds(b.p10)]),
      stack: 'all',
      showArea: true,
      areaOpacity: 0,
      lineWidth: 0,
      color: themeColors.muted,
      visible: false,
    },
    {
      name: 'All blocks, middle 80%',
      data: band.map((b): [number, number | null] => [
        noon(b.day),
        b.p10 === null || b.p90 === null ? null : (b.p90 - b.p10) / 1000,
      ]),
      stack: 'all',
      showArea: true,
      areaOpacity: 0.2,
      lineWidth: 0,
      color: themeColors.muted,
    },
    {
      name: ORPHANED,
      data: data.orphans.map((b): [number, number] => [
        b.slot_start_date_time ?? 0,
        Math.min(b.first_seen_p50_ms ?? 0, CHART_MS) / 1000,
      ]),
      color: themeColors.warning,
      lineWidth: 0,
      showSymbol: true,
      symbolSize: 7,
      showEndLabel: false,
    },
    { name: 'Votes due', data: due, color: themeColors.foreground, lineStyle: 'dashed', lineWidth: 1 },
  ];
  const markLines: MarkLineConfig[] = forkInView ? [{ xValue: forkTime, label: 'Gloas' }] : [];
  return (
    <MultiLineChart
      series={series}
      xAxis={{ type: 'time', min: start, max: end }}
      yAxis={{
        name: 'Seconds from slot start',
        min: 0,
        max: CHART_MS / 1000,
        formatter: v => (v < CHART_MS / 1000 ? `${v} s` : `${v}+ s`),
      }}
      height={260}
      showLegend
      legendPosition="top"
      endLabels={false}
      markLines={markLines}
      tooltipTrigger="item"
      tooltipFormatter={tooltip}
    />
  );
}

/** The share of blocks that had arrived by each point of the slot, slot 0 against slots 2–31 */
function Distribution({
  data,
  include,
  votesDueMs,
}: {
  data: Arrivals;
  include: (day: string) => boolean;
  votesDueMs: number;
}): JSX.Element {
  const themeColors = useThemeColors();
  const slot0 = arrivedBy(arrivalCounts(data.histogram, '0', include), CHART_MS);
  const rest = arrivedBy(arrivalCounts(data.histogram, '2-31', include), CHART_MS);
  if (slot0.length === 0) return <p className="text-sm text-muted">No block arrivals for these days yet.</p>;
  return (
    <MultiLineChart
      series={[
        { name: 'Slot 0', color: themeColors.primary, lineWidth: 2, data: slot0 },
        { name: 'Slots 2–31', color: themeColors.muted, lineWidth: 2, lineStyle: 'dashed', data: rest },
      ]}
      xAxis={{ type: 'value', name: 'Slot Time (s)', min: 0, max: CHART_MS / 1000, interval: 1 }}
      yAxis={{ name: 'Blocks seen', min: 0, max: 100, formatter: v => `${v}%` }}
      height={260}
      showLegend
      legendPosition="top"
      endLabels={false}
      markLines={[{ xValue: votesDueMs / 1000, label: 'Votes due', labelOrientation: 'horizontal' }]}
    />
  );
}
