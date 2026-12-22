import { type JSX, useMemo } from 'react';
import clsx from 'clsx';
import type {
  FctBlockFirstSeenBySlotInEpochDaily,
  FctBlockImportBySlotInEpochDaily,
  FctBlockPayloadFirstSeenHistogramByBuilderDaily,
} from '@/api/types.gen';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Alert } from '@/components/Feedback/Alert';
import { Badge, type BadgeColor } from '@/components/Elements/Badge';
import { Table } from '@/components/Lists/Table';
import { Disclosure } from '@/components/Layout/Disclosure';
import { ClientImportRange } from '@/pages/ethereum/consensus/epoch-boundary/components/ClientImportRange';
import { SlotRace, type RaceLane } from '@/pages/ethereum/consensus/epoch-boundary/components/SlotRace';
import {
  MIN_SAMPLE,
  importByClient,
  timingStages,
  type SlotGroup,
  type TimingStage,
  type TimingValue,
} from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

const STAGES: Record<TimingStage['id'], { name: string; detail: string; layer: string; color: BadgeColor }> = {
  'first-seen': {
    name: 'Block first seen',
    detail: 'From slot start, the median across beacon nodes',
    layer: 'CL',
    color: 'blue',
  },
  'block-to-head': {
    name: 'Block to head',
    detail: "From a node's block_gossip arrival to its head event",
    layer: 'CL',
    color: 'blue',
  },
  'arrival-to-new-payload': {
    name: 'Arrival to newPayload',
    detail: 'Before Gloas: from arrival to the engine call',
    layer: 'CL',
    color: 'blue',
  },
  'new-payload': {
    name: 'engine_newPayload',
    detail: 'How long the execution client takes to validate the payload',
    layer: 'EL',
    color: 'green',
  },
  'new-payload-to-head': {
    name: 'newPayload to head',
    detail: 'Before Gloas: from the end of the engine call to head',
    layer: 'CL',
    color: 'blue',
  },
  'payload-seen': {
    name: 'Payload envelope first seen',
    detail: "From slot start, when half of builders' payloads that made it on chain were in",
    layer: 'Builder',
    color: 'purple',
  },
  'payload-seen-p90': {
    name: 'Payload envelope, 90th percentile',
    detail: 'From slot start, when nine in ten of those payloads were in',
    layer: 'Builder',
    color: 'purple',
  },
};

const LANES: { group: SlotGroup; label: string; tone: RaceLane['tone'] }[] = [
  { group: '0', label: 'Slot 0', tone: 'primary' },
  { group: '2-31', label: 'Slots 2–31', tone: 'muted' },
];

/** The points of the slot each lane passes, from the stages with enough samples */
function raceLanes(stages: TimingStage[]): RaceLane[] {
  const time = (id: TimingStage['id'], group: SlotGroup): number | null => {
    const value = stages.find(s => s.id === id)?.byGroup[group];
    return value && enough(value) ? value.ms : null;
  };
  return LANES.flatMap(({ group, label, tone }) => {
    const seen = time('first-seen', group);
    if (seen === null) return [];
    const toHead = time('block-to-head', group);
    return [
      {
        label,
        tone,
        seen,
        head: toHead === null ? null : seen + toHead,
        payload: time('payload-seen', group),
        payloadP90: time('payload-seen-p90', group),
      },
    ];
  });
}

const ms = (v: number): string => `${v.toLocaleString()} ms`;

const enough = (v: TimingValue): v is { ms: number; n: number } => v.ms !== null && v.n >= MIN_SAMPLE;

/** A time with its sample count, or the count alone below the sample floor */
function TimeValue({ value }: { value: TimingValue }): JSX.Element {
  return (
    <span className="flex flex-col">
      <span className={clsx('text-xs sm:text-sm', enough(value) ? 'font-semibold text-foreground' : 'text-muted')}>
        {enough(value) ? ms(value.ms) : value.n > 0 ? 'too few' : '–'}
      </span>
      <span className="text-xs text-muted tabular-nums">n {value.n.toLocaleString()}</span>
    </span>
  );
}

/** Slot 0 minus slots 2–31, when both clear the sample floor */
function difference(slot0: TimingValue, rest: TimingValue): string {
  if (!enough(slot0) || !enough(rest)) return '–';
  const d = slot0.ms - rest.ms;
  return `${d > 0 ? '+' : d < 0 ? '−' : ''}${ms(Math.abs(d))}`;
}

interface SlotZeroTimingCardProps {
  firstSeen: FctBlockFirstSeenBySlotInEpochDaily[];
  imports: FctBlockImportBySlotInEpochDaily[];
  /** When every builder's payloads reached beacon nodes, per day */
  payloads: FctBlockPayloadFirstSeenHistogramByBuilderDaily[];
  /** Keeps the days the card covers */
  include: (day: string) => boolean;
  /** Names the days the card covers when they are not the whole window */
  scope?: string;
  /** What is due when in the slots the card covers */
  deadlines: { label: string; ms: number }[];
  isLoading: boolean;
  error: Error | null;
}

/** Where canonical slot-0 blocks spend more time than blocks at slots 2–31 */
export function SlotZeroTimingCard({
  firstSeen,
  imports,
  payloads,
  include,
  scope,
  deadlines,
  isLoading,
  error,
}: SlotZeroTimingCardProps): JSX.Element {
  const stages = useMemo(
    () =>
      timingStages(firstSeen, imports, payloads, include).filter(s =>
        Object.values(s.byGroup).some(v => v.n >= MIN_SAMPLE)
      ),
    [firstSeen, imports, payloads, include]
  );
  const clients = useMemo(() => importByClient(imports, include), [imports, include]);
  const lanes = useMemo(() => raceLanes(stages), [stages]);

  return (
    <Card
      title="Where slot 0 loses time"
      subtitle={`Median times across beacon nodes, in seconds from slot start${scope ? `. ${scope}.` : ''}`}
    >
      {error ? (
        <Alert variant="error" title="Could not load the timing rollups" description={error.message} />
      ) : isLoading ? (
        <LoadingContainer className="h-114 lg:h-97" />
      ) : stages.length === 0 ? (
        <p className="text-sm text-muted">No timing data for these days yet.</p>
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid gap-6 *:min-w-0 lg:grid-cols-5 lg:gap-8">
            <div className="flex flex-col gap-4 lg:col-span-3">
              <RaceLegend lanes={lanes} />
              {lanes.length > 0 && <SlotRace lanes={lanes} deadlines={deadlines} />}
              {lanes.some(l => l.payload !== null) && (
                <p className="text-xs text-muted">
                  Payload times cover only builders&apos; payloads that made it on chain. They leave out self-built and
                  empty blocks.
                </p>
              )}
            </div>
            {clients.length > 0 && (
              <div className="hidden lg:col-span-2 lg:block">
                <h4 className="mb-4 text-sm/6 font-semibold text-foreground">Block to head, by receiving client</h4>
                <ClientImportRange clients={clients} />
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1">
            {clients.length > 0 && (
              <Disclosure title="Block to head, by receiving client" className="lg:hidden" panelClassName="py-3">
                <ClientImportRange clients={clients} />
              </Disclosure>
            )}
            <Disclosure title="Every stage" panelClassName="pt-5">
              <Table<TimingStage>
                variant="nested"
                data={stages}
                getRowKey={row => row.id}
                columns={[
                  {
                    header: 'Stage',
                    accessor: row => (
                      <span className="flex flex-col gap-0.5 whitespace-normal">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-foreground">
                          {STAGES[row.id].name}
                          <Badge size="small" color={STAGES[row.id].color}>
                            {STAGES[row.id].layer}
                          </Badge>
                        </span>
                        <span className="hidden text-xs text-muted sm:block">{STAGES[row.id].detail}</span>
                      </span>
                    ),
                  },
                  { header: 'Slot 0', accessor: row => <TimeValue value={row.byGroup['0']} /> },
                  {
                    header: 'Slot 1',
                    accessor: row => <TimeValue value={row.byGroup['1']} />,
                    cellClassName: 'hidden sm:table-cell',
                    headerClassName: 'hidden sm:table-cell',
                  },
                  { header: 'Slots 2–31', accessor: row => <TimeValue value={row.byGroup['2-31']} /> },
                  {
                    header: 'Difference',
                    accessor: row => difference(row.byGroup['0'], row.byGroup['2-31']),
                    cellClassName: 'hidden text-right font-semibold text-foreground tabular-nums sm:table-cell',
                    headerClassName: 'hidden text-right sm:table-cell',
                  },
                ]}
              />
            </Disclosure>
          </div>
        </div>
      )}
    </Card>
  );
}

/** What each mark of the race stands for */
function RaceLegend({ lanes }: { lanes: RaceLane[] }): JSX.Element {
  const marks = [
    { name: 'Block seen', className: 'rounded-full border-2 border-foreground', shown: true },
    { name: 'Block is head', className: 'rounded-full bg-foreground', shown: lanes.some(l => l.head !== null) },
    {
      name: 'Payload seen, dotted to when 90% are',
      className: 'rounded-2xs bg-foreground',
      shown: lanes.some(l => l.payload !== null),
    },
  ];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {marks
        .filter(m => m.shown)
        .map(m => (
          <li key={m.name} className="flex items-center gap-1.5">
            <span aria-hidden className={clsx('size-2.5', m.className)} />
            {m.name}
          </li>
        ))}
    </ul>
  );
}
