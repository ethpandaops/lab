import { type JSX, useMemo } from 'react';
import clsx from 'clsx';
import type {
  FctBlockFirstSeenBySlotInEpochDaily,
  FctBlockImportBySlotInEpochDaily,
  FctBlockPayloadFirstSeenBySlotInEpochDaily,
} from '@/api/types.gen';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Alert } from '@/components/Feedback/Alert';
import { Badge, type BadgeColor } from '@/components/Elements/Badge';
import { Table } from '@/components/Lists/Table';
import { ClientLogo } from '@/components/Ethereum/ClientLogo';
import {
  MIN_SAMPLE,
  emptyPayloads,
  importByClient,
  timingStages,
  type ClientImport,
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
    detail: "From slot start, an external builder's delivered payload",
    layer: 'Builder',
    color: 'purple',
  },
};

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
  payloads: FctBlockPayloadFirstSeenBySlotInEpochDaily[];
  /** Keeps the days the card covers */
  include: (day: string) => boolean;
  /** Names the days the card covers when they are not the whole window, such as "Since Gloas on 15 Dec" */
  scope?: string;
  isLoading: boolean;
  error: Error | null;
}

/** Where canonical slot-0 blocks spend more time than blocks at slots 2–31, stage by stage */
export function SlotZeroTimingCard({
  firstSeen,
  imports,
  payloads,
  include,
  scope,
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
  const empty0 = emptyPayloads(payloads, '0', include);
  const emptyRest = emptyPayloads(payloads, '2-31', include);

  return (
    <Card
      title="Where slot 0 loses time"
      subtitle={`${scope ? `${scope}. ` : ''}Each time is an average of daily medians, weighted by each day's count. n counts blocks for first-seen times and node observations for the rest.`}
    >
      {error ? (
        <Alert variant="error" title="Could not load the timing rollups" description={error.message} />
      ) : isLoading && stages.length === 0 ? (
        <LoadingContainer className="h-64" />
      ) : stages.length === 0 ? (
        <p className="text-sm text-muted">No timing data for these days yet.</p>
      ) : (
        <div className="flex flex-col gap-6">
          <Table<TimingStage>
            variant="nested"
            data={stages}
            getRowKey={row => row.id}
            columns={[
              {
                header: 'Stage',
                accessor: row => (
                  <span className="flex flex-col gap-0.5">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-foreground">
                      {STAGES[row.id].name}
                      <Badge size="small" color={STAGES[row.id].color}>
                        {STAGES[row.id].layer}
                      </Badge>
                    </span>
                    <span className="hidden text-xs text-muted sm:block">{STAGES[row.id].detail}</span>
                  </span>
                ),
                cellClassName: 'whitespace-normal',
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

          {clients.length > 0 && (
            <div>
              <h4 className="text-sm/6 font-semibold text-foreground">
                Block to head by receiving client{' '}
                <span className="font-normal text-muted">on Xatu&apos;s own beacon nodes</span>
              </h4>
              <Table<ClientImport>
                variant="nested"
                data={clients}
                getRowKey={row => row.client}
                columns={[
                  {
                    header: 'Client',
                    accessor: row => (
                      <span className="flex items-center gap-2 text-sm text-foreground capitalize">
                        <ClientLogo client={row.client} size={16} noLink />
                        {row.client}
                      </span>
                    ),
                  },
                  { header: 'Slot 0', accessor: row => <TimeValue value={row.slot0} /> },
                  { header: 'Slots 2–31', accessor: row => <TimeValue value={row.rest} /> },
                  {
                    header: 'Difference',
                    accessor: row => difference(row.slot0, row.rest),
                    cellClassName: 'text-right font-semibold text-foreground tabular-nums',
                    headerClassName: 'text-right',
                  },
                ]}
              />
            </div>
          )}

          <div className="flex flex-col gap-1 border-t border-border pt-4 text-xs text-muted">
            {empty0.empty + emptyRest.empty > 0 && (
              <p>
                Empty payloads: {empty0.empty.toLocaleString()} at slot 0, of which nodes saw{' '}
                {empty0.seen.toLocaleString()}, and {emptyRest.empty.toLocaleString()} at slots 2–31, of which nodes saw{' '}
                {emptyRest.seen.toLocaleString()}. Payload times cover delivered payloads only.
              </p>
            )}
            <p>
              Import times are left out for grandine and silver, whose block_gossip event fires at or after import. For
              Gloas blocks, they are also left out for teku, whose head event waits for the payload, and lighthouse,
              whose slot-0 head event comes seconds after the block. Before Gloas, newPayload sits between arrival and
              head. From Gloas on, it runs on the payload after head, so the split rows cover pre-Gloas blocks only.
            </p>
          </div>
        </div>
      )}
    </Card>
  );
}
