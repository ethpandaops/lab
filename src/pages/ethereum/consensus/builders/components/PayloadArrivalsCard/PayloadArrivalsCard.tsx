import type { JSX } from 'react';
import clsx from 'clsx';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import type { FctBlockPayloadFirstSeenHistogramByBuilderDaily } from '@/api/types.gen';
import {
  payloadArrivals,
  type BuilderOperator,
  type OperatorOf,
} from '@/pages/ethereum/consensus/builders/utils/builders';
import { CONTROL_CLASS } from '@/pages/ethereum/consensus/epoch-boundary/constants';
import { arrivedBy } from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

/** Slots 1–31 of the epoch, or slot 0 */
type SlotFilter = 'later' | 'first';

const SLOT_FILTERS: { value: SlotFilter; label: string }[] = [
  { value: 'later', label: 'Slots 1–31' },
  { value: 'first', label: 'Slot 0' },
];

/** Blocks a builder needs before its line is drawn */
const MIN_BLOCKS = 100;

/** Milliseconds of the slot the chart shows; the payload is due at 6 s */
const CHART_MS = 7000;

/** The first second by which half of a builder's payloads had arrived, or never */
const halfArrived = (arrived: [number, number][]): number => arrived.find(([, share]) => share >= 50)?.[0] ?? Infinity;

/** Lines differ in dash as well as colour, because operators' fixed colours include near neighbours such as red and rose */
const LINE_STYLES = ['solid', 'dashed', 'dotted'] as const;

interface PayloadArrivalsCardProps {
  rows: FctBlockPayloadFirstSeenHistogramByBuilderDaily[];
  operatorOf: OperatorOf;
  colorOf: (operator: BuilderOperator) => string;
  /** The days the rows cover */
  scope: string;
  slots: SlotFilter;
  onSlotsChange: (slots: SlotFilter) => void;
  isLoading: boolean;
  error: Error | null;
}

/** The share of each large builder's blocks whose payload had reached beacon nodes by each point of the slot */
export function PayloadArrivalsCard({
  rows,
  operatorOf,
  colorOf,
  scope,
  slots,
  onSlotsChange,
  isLoading,
  error,
}: PayloadArrivalsCardProps): JSX.Element {
  // The legend lists the fastest first, in the order the lines rise
  const builders = payloadArrivals(rows, operatorOf, group => (group === '0') === (slots === 'first'))
    .filter(b => b.blocks >= MIN_BLOCKS)
    .map((b, i) => ({
      operator: b.operator,
      lineStyle: LINE_STYLES[i % LINE_STYLES.length],
      arrived: arrivedBy(b.seen, CHART_MS, b.blocks),
    }))
    .sort((a, b) => halfArrived(a.arrived) - halfArrived(b.arrived));

  return (
    <PopoutCard
      title="When payloads arrive, by builder"
      subtitle={scope}
      modalDescription={`The five builders with the most blocks, each with ${MIN_BLOCKS} or more. A payload counts once the median reporting node has seen it, and never if none did.`}
      anchorId="payload-arrivals"
      modalSize="full"
    >
      {({ inModal }) =>
        error ? (
          <Alert variant="error" title="Could not load payload arrivals" description={error.message} />
        ) : isLoading ? (
          <LoadingContainer className="h-80" />
        ) : (
          <>
            <SegmentedControl
              options={SLOT_FILTERS}
              value={slots}
              onChange={onSlotsChange}
              ariaLabel="Slots of the epoch"
              className={clsx('mb-4', CONTROL_CLASS)}
            />
            {builders.length === 0 ? (
              <p className="text-sm text-muted">
                {rows.length === 0
                  ? 'No payload arrivals for these days yet.'
                  : `No builder won ${MIN_BLOCKS} of these blocks in this range.`}
              </p>
            ) : (
              <MultiLineChart
                series={builders.map(b => ({
                  name: b.operator.name,
                  color: colorOf(b.operator),
                  lineStyle: b.lineStyle,
                  lineWidth: 2,
                  data: b.arrived,
                }))}
                xAxis={{ type: 'value', name: 'Slot Time (s)', min: 0, max: CHART_MS / 1000, interval: 1 }}
                yAxis={{ name: 'Payloads seen', min: 0, max: 100, formatter: v => `${v}%` }}
                height={inModal ? 600 : 300}
                showLegend
                legendPosition="top"
                endLabels={false}
                markLines={[
                  { xValue: 3, label: 'Votes due', labelOrientation: 'horizontal' },
                  { xValue: 6, label: 'Payload due', labelOrientation: 'horizontal' },
                ]}
              />
            )}
          </>
        )
      }
    </PopoutCard>
  );
}
