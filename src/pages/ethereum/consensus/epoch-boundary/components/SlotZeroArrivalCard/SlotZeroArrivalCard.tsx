import { type JSX, type ReactNode, useState } from 'react';
import { MultiLineChart } from '@/components/Charts/MultiLine';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useSlotZeroArrivals } from '@/pages/ethereum/consensus/epoch-boundary/hooks/useSlotZeroArrivals';
import { arrivalCounts, arrivedBy } from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

type View = 'distribution' | 'daily';

const VIEWS: { value: View; label: string }[] = [
  { value: 'distribution', label: 'Distribution' },
  { value: 'daily', label: 'Daily median' },
];

/** Milliseconds of the slot the chart shows */
const CHART_MS = 8000;

interface SlotZeroArrivalCardProps {
  /** The window's days, oldest first */
  days: string[];
  /** Keeps the whole days the distribution covers */
  include: (day: string) => boolean;
  /** Names those days when they are not the whole window */
  scope: string | undefined;
  /** When votes are due in the slots the distribution covers, in milliseconds */
  votesDueMs: number;
  /** The daily medians chart */
  daily: ReactNode;
  children: ReactNode;
}

/** When slot-0 blocks reach beacon nodes, against slots 2–31 */
export function SlotZeroArrivalCard({
  days,
  include,
  scope,
  votesDueMs,
  daily,
  children,
}: SlotZeroArrivalCardProps): JSX.Element {
  const [view, setView] = useState<View>('distribution');
  const { data, isLoading, error } = useSlotZeroArrivals(days);
  const subtitles: Record<View, string> = {
    distribution: `Share of blocks the median beacon node had seen by then${scope ? `. ${scope}.` : ''}`,
    daily: "Daily median of each canonical block's median arrival across beacon nodes",
  };

  return (
    <Card title="When slot-0 blocks arrive" subtitle={subtitles[view]}>
      <SegmentedControl options={VIEWS} value={view} onChange={setView} ariaLabel="Arrival view" className="mb-4" />
      {view === 'daily' ? (
        daily
      ) : error ? (
        <Alert variant="error" title="Could not load block arrivals" description={error.message} />
      ) : isLoading || !data ? (
        <LoadingContainer className="h-65" />
      ) : data.length === 0 ? (
        <p className="text-sm text-muted">No block arrivals for these days yet.</p>
      ) : (
        <Distribution data={data} include={include} votesDueMs={votesDueMs} />
      )}
      {children}
    </Card>
  );
}

/** The share of blocks that had arrived by each point of the slot, slot 0 against slots 2–31 */
function Distribution({
  data,
  include,
  votesDueMs,
}: {
  data: NonNullable<ReturnType<typeof useSlotZeroArrivals>['data']>;
  include: (day: string) => boolean;
  votesDueMs: number;
}): JSX.Element {
  const themeColors = useThemeColors();
  const slot0 = arrivedBy(arrivalCounts(data, '0', include), CHART_MS);
  const rest = arrivedBy(arrivalCounts(data, '2-31', include), CHART_MS);
  if (slot0.length === 0) return <p className="text-sm text-muted">No block arrivals for these days yet.</p>;
  return (
    <MultiLineChart
      series={[
        { name: 'Slot 0', color: themeColors.primary, lineWidth: 2, data: slot0 },
        { name: 'Slots 2–31', color: themeColors.muted, lineWidth: 2, lineStyle: 'dashed', data: rest },
      ]}
      xAxis={{ type: 'value', name: 'Slot Time (s)', min: 0, max: CHART_MS / 1000, interval: 1 }}
      yAxis={{ name: 'Share of blocks', min: 0, max: 100, formatter: v => `${v}%` }}
      height={260}
      showLegend
      legendPosition="top"
      endLabels={false}
      markLines={[{ xValue: votesDueMs / 1000, label: 'Votes due', labelOrientation: 'horizontal' }]}
    />
  );
}
