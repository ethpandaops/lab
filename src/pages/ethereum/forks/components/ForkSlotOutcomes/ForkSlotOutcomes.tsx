import type { JSX } from 'react';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Table } from '@/components/Lists/Table';
import { outcomeAt, usePayloadOutcomes, type PayloadOutcomes } from '@/hooks/usePayloadOutcomes';
import { SLOTS_PER_EPOCH } from '@/utils/beacon';
import type { PayloadOutcome } from '@/utils/epbs';
import { formatShare } from '@/utils/number';
import type { ForkSlotOutcomesProps } from './ForkSlotOutcomes.types';

const MAX_EPOCHS = 32;

interface OutcomeRow {
  label: string;
  period: 'Before' | 'After';
  values: PayloadOutcome[];
}

/** Up to `limit` consecutive complete epochs from `first`, stepping by `step`, each slot's outcome one of `allowed` */
function completeEpochs(
  payloads: PayloadOutcomes,
  first: number,
  step: 1 | -1,
  limit: number,
  allowed: PayloadOutcome[]
): PayloadOutcome[][] {
  const epochs: PayloadOutcome[][] = [];
  for (let epoch = first; epochs.length < limit; epoch += step) {
    const slots = Array.from({ length: SLOTS_PER_EPOCH }, (_, i) => outcomeAt(payloads, epoch * SLOTS_PER_EPOCH + i));
    if (!slots.every((outcome): outcome is PayloadOutcome => !!outcome && allowed.includes(outcome))) break;
    epochs.push(slots);
  }
  return epochs;
}

function rate(values: PayloadOutcome[], outcome: PayloadOutcome): JSX.Element {
  const count = values.filter(value => value === outcome).length;
  return (
    <div className="flex flex-col">
      <span className="text-xs font-medium text-foreground sm:text-sm">{formatShare(count / values.length)}</span>
      <span className="text-xs text-muted">
        {count} of {values.length}
      </span>
    </div>
  );
}

const GROUPS = [
  { label: 'Epoch starts', include: (i: number) => i % SLOTS_PER_EPOCH === 0 },
  { label: 'Other slots', include: (i: number) => i % SLOTS_PER_EPOCH !== 0 },
  { label: 'All slots', include: () => true },
];

/**
 * Missed, empty and full slot rates in up to 32 complete epochs on each side of Gloas. The activation epoch belongs
 * to the post-fork window; the genesis epoch, without a proposal in its first slot, never counts. Renders nothing on a
 * network without the outcome table.
 */
export function ForkSlotOutcomes({ epoch }: ForkSlotOutcomesProps): JSX.Element | null {
  const width = Math.max(0, Math.min(epoch - 1, MAX_EPOCHS));
  const payloads = usePayloadOutcomes((epoch - width) * SLOTS_PER_EPOCH, (width + MAX_EPOCHS) * SLOTS_PER_EPOCH);
  const { state } = payloads;
  if (state === 'missing') return null;

  const beforeEpochs = completeEpochs(payloads, epoch - 1, -1, width, ['Full', 'Missed']);
  const afterEpochs = completeEpochs(payloads, epoch, 1, MAX_EPOCHS, ['Full', 'Empty', 'Missed']);
  const epochs = Math.min(beforeEpochs.length, afterEpochs.length);
  const before = beforeEpochs.slice(0, epochs).flat();
  const after = afterEpochs.slice(0, epochs).flat();
  const rows: OutcomeRow[] = GROUPS.flatMap(({ label, include }) => [
    { label, period: 'Before', values: before.filter((_, i) => include(i)) },
    { label, period: 'After', values: after.filter((_, i) => include(i)) },
  ]);

  return (
    <Card
      title="Slot outcomes at the fork"
      subtitle={
        state === 'ready' && epochs > 0
          ? `${epochs} complete ${epochs === 1 ? 'epoch' : 'epochs'} on each side of Gloas. Orphaned proposals count as missed. An empty block landed without its payload.`
          : undefined
      }
      allowContentOverflow
    >
      {state === 'loading' ? (
        <div className="flex flex-col gap-3">
          <LoadingContainer className="h-6 rounded-xs" />
          {GROUPS.flatMap(group => [
            <LoadingContainer key={`${group.label}-before`} className="h-10 rounded-xs" />,
            <LoadingContainer key={`${group.label}-after`} className="h-10 rounded-xs" />,
          ])}
        </div>
      ) : state === 'error' ? (
        <Alert variant="error" title="Could not load slot outcomes" />
      ) : epochs === 0 ? (
        <p className="text-sm text-muted">
          {payloads.coveredFrom > (epoch - 1) * SLOTS_PER_EPOCH
            ? 'Slot outcomes do not reach back to Gloas yet'
            : afterEpochs.length === 0
              ? 'No complete epoch after Gloas yet'
              : 'No complete epoch before Gloas to compare'}
        </p>
      ) : (
        <Table
          variant="nested"
          data={rows}
          getRowKey={row => `${row.label}-${row.period}`}
          columns={[
            {
              header: 'Slots',
              accessor: row => (
                <div className="flex flex-col">
                  <span className="text-xs text-foreground sm:text-sm">{row.label}</span>
                  <span className="text-xs text-muted">{row.period} Gloas</span>
                </div>
              ),
            },
            { header: 'Missed', accessor: row => rate(row.values, 'Missed'), cellClassName: 'tabular-nums' },
            {
              header: 'Empty',
              accessor: row =>
                row.period === 'Before' ? <span className="text-muted">n/a</span> : rate(row.values, 'Empty'),
              cellClassName: 'tabular-nums',
            },
            { header: 'Full', accessor: row => rate(row.values, 'Full'), cellClassName: 'tabular-nums' },
          ]}
        />
      )}
    </Card>
  );
}
