import { type JSX, type ReactNode, useMemo, useState } from 'react';
import { MultiLineChart, formatUtcTime, type MarkLineConfig, type SeriesData } from '@/components/Charts/MultiLine';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { useThemeColors } from '@/hooks/useThemeColors';
import { formatSlot, getDataVizColors } from '@/utils';
import { useSlotZeroArrivals } from '@/pages/ethereum/consensus/epoch-boundary/hooks/useSlotZeroArrivals';
import {
  arrivalBandWithout,
  arrivalCounts,
  arrivedBy,
} from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

type View = 'blocks' | 'distribution' | 'daily';

/** Later arrivals sit at the top of the chart */
const CHART_MS = 8000;
const DAY_SECONDS = 86_400;

const seconds = (ms: number | null): number | null => (ms === null ? null : ms / 1000);

interface SlotZeroArrivalCardProps {
  /** The window's days, oldest first */
  days: string[];
  /** The operator with the most orphaned slot-0 blocks, whose blocks are drawn one by one */
  operator: { id: string; name: string } | undefined;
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
  /** The daily medians chart */
  daily: ReactNode;
  /** The shares first seen after votes were due, beside the distribution */
  late: ReactNode;
}

/** When slot-0 blocks reach beacon nodes: one operator's blocks against everyone else's, and slot 0 against slots 2–31 */
export function SlotZeroArrivalCard({
  days,
  operator,
  include,
  scope,
  crossesFork,
  votesDueMs,
  forkTime,
  daily,
  late,
}: SlotZeroArrivalCardProps): JSX.Element {
  const [picked, setPicked] = useState<View>('distribution');
  const { data, isLoading, error } = useSlotZeroArrivals(days, operator?.id);
  const views: { value: View; label: string }[] = [
    { value: 'distribution', label: 'All blocks' },
    ...(operator ? [{ value: 'blocks' as const, label: operator.name }] : []),
    { value: 'daily', label: 'Daily median' },
  ];
  const view = views.some(v => v.value === picked) ? picked : 'distribution';

  return (
    <Card
      title="When slot-0 blocks arrive"
      subtitle={view === 'distribution' ? scope : crossesFork && 'Before and since Gloas'}
    >
      <SegmentedControl options={views} value={view} onChange={setPicked} ariaLabel="Arrival view" className="mb-4" />
      {view === 'daily' ? (
        daily
      ) : error ? (
        <Alert variant="error" title="Could not load block arrivals" description={error.message} />
      ) : isLoading || !data ? (
        <LoadingContainer className="h-65" />
      ) : data.histogram.length === 0 ? (
        <p className="text-sm text-muted">No block arrivals for these days yet.</p>
      ) : view === 'blocks' && operator ? (
        <OperatorBlocks days={days} data={data} name={operator.name} forkTime={forkTime} />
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
type Block = Arrivals['blocks'][number];

/** Each of the operator's slot-0 blocks, over the middle 80% of everyone else's that day */
function OperatorBlocks({
  days,
  data,
  name,
  forkTime,
}: {
  days: string[];
  data: Arrivals;
  name: string;
  forkTime: number | undefined;
}): JSX.Element {
  const themeColors = useThemeColors();
  const start = Date.parse(`${days[0]}T00:00:00Z`) / 1000;
  const end = Date.parse(`${days.at(-1)}T00:00:00Z`) / 1000 + DAY_SECONDS;
  const band = useMemo(() => arrivalBandWithout(data.histogram, data.blocks, days), [data, days]);
  const { DATA_COLORS } = getDataVizColors();
  const canonical = data.blocks.filter(b => b.proposal_status === 'canonical');
  const orphaned = data.blocks.filter(b => b.proposal_status === 'orphaned');
  const points = (blocks: Block[]): [number, number][] =>
    blocks.map(b => [b.slot_start_date_time ?? 0, Math.min(b.first_seen_p50_ms ?? 0, CHART_MS) / 1000]);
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
  const canonicalName = `${name}, canonical`;
  const orphanedName = `${name}, orphaned`;
  const tooltip = (params: unknown): string => {
    const { seriesName, dataIndex } = params as { seriesName: string; dataIndex: number };
    const block = { [canonicalName]: canonical, [orphanedName]: orphaned }[seriesName]?.[dataIndex];
    if (!block) return '';
    return [
      `<strong>${formatUtcTime(block.slot_start_date_time ?? 0)}</strong>`,
      `Slot ${formatSlot(block.slot ?? 0)}, ${block.proposal_status}`,
      `First seen ${((block.first_seen_p50_ms ?? 0) / 1000).toFixed(1)} s into the slot`,
    ].join('<br/>');
  };
  const dots = { lineWidth: 0, showSymbol: true, showEndLabel: false };
  const series: SeriesData[] = [
    {
      name: '_others_base',
      data: band.map((b): [number, number | null] => [noon(b.day), seconds(b.p10)]),
      stack: 'others',
      showArea: true,
      areaOpacity: 0,
      lineWidth: 0,
      color: themeColors.muted,
      visible: false,
    },
    {
      name: 'Everyone else, middle 80%',
      data: band.map((b): [number, number | null] => [
        noon(b.day),
        b.p10 === null || b.p90 === null ? null : (b.p90 - b.p10) / 1000,
      ]),
      stack: 'others',
      showArea: true,
      areaOpacity: 0.2,
      lineWidth: 0,
      color: themeColors.muted,
    },
    { name: canonicalName, data: points(canonical), color: DATA_COLORS.blue, symbolSize: 5, ...dots },
    { name: orphanedName, data: points(orphaned), color: themeColors.danger, symbolSize: 9, ...dots },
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
        { name: 'Slots 2–31', color: themeColors.muted, lineWidth: 2, data: rest },
      ]}
      xAxis={{ type: 'value', name: 'Slot Time (s)', min: 0, max: CHART_MS / 1000, interval: 1 }}
      yAxis={{ name: 'Blocks seen (%)', min: 0, max: 100, formatter: v => `${v}%` }}
      height={260}
      showLegend
      legendPosition="top"
      endLabels={false}
      markLines={[{ xValue: votesDueMs / 1000, label: 'Votes due', color: themeColors.muted, lineStyle: 'dashed' }]}
    />
  );
}
