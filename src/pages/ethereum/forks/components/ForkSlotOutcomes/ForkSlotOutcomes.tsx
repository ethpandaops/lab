import type { JSX } from 'react';
import type { FctSlotPayloadOutcome } from '@/api';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Table } from '@/components/Lists/Table';
import { usePayloadOutcomes } from '@/hooks/usePayloadOutcomes';
import { SLOTS_PER_EPOCH } from '@/utils/beacon';
import type { ForkSlotOutcomesProps } from './ForkSlotOutcomes.types';

const MAX_EPOCHS = 32;
const outcomes = ['missed', 'empty', 'full'] as const;

/** Keep complete, contiguous epochs on both sides. Never count an unresolved slot as a miss. */
function compare(rows: FctSlotPayloadOutcome[], pivot: number): { before: string[]; after: string[] } {
  const slots = new Map(rows.map(row => [row.slot, row.payload_outcome]));
  const before: string[] = [];
  const after: string[] = [];
  for (let epoch = 0; epoch < MAX_EPOCHS; epoch++) {
    const left = pivot - (epoch + 1) * SLOTS_PER_EPOCH;
    const right = pivot + epoch * SLOTS_PER_EPOCH;
    const pre = Array.from({ length: SLOTS_PER_EPOCH }, (_, i) => slots.get(left + i) ?? '');
    const post = Array.from({ length: SLOTS_PER_EPOCH }, (_, i) => slots.get(right + i) ?? '');
    if (
      !pre.every(value => value === 'missed' || value === 'full') ||
      !post.every(value => outcomes.some(key => key === value))
    )
      break;
    before.push(...pre);
    after.push(...post);
  }
  return { before, after };
}

function rate(values: string[], outcome: string): JSX.Element {
  const count = values.filter(value => value === outcome).length;
  return (
    <div className="flex flex-col text-xs tabular-nums sm:text-sm">
      <span className="font-medium">{((100 * count) / values.length).toFixed(2)}%</span>
      <span className="text-xs text-muted">
        {count} of {values.length}
      </span>
    </div>
  );
}

/** The activation epoch belongs to the post-fork window. Each epoch contributes one epoch start. */
export function ForkSlotOutcomes({ epoch }: ForkSlotOutcomesProps): JSX.Element {
  const pivot = epoch * SLOTS_PER_EPOCH;
  const width = Math.min(epoch, MAX_EPOCHS) * SLOTS_PER_EPOCH;
  const query = usePayloadOutcomes(pivot - width, width * 2);
  const { before, after } = compare(query.data ?? [], pivot);
  const epochs = after.length / SLOTS_PER_EPOCH;
  const groups = [
    { label: 'Epoch starts', include: (i: number) => i % SLOTS_PER_EPOCH === 0 },
    { label: 'Other slots', include: (i: number) => i % SLOTS_PER_EPOCH !== 0 },
    { label: 'All slots', include: () => true },
  ];
  return (
    <Card
      title="Slot outcomes at the fork"
      subtitle={
        epochs && !query.isError
          ? `${epochs} complete ${epochs === 1 ? 'epoch' : 'epochs'} on each side of Gloas. Orphaned proposals count as missed.`
          : undefined
      }
    >
      {query.isLoading ? (
        <LoadingContainer className="h-64 rounded-sm" />
      ) : query.isError ? (
        <p role="alert">Couldn’t load slot outcomes.</p>
      ) : !epochs ? (
        <p className="text-sm text-muted">A complete epoch on each side of Gloas is needed for comparison.</p>
      ) : (
        <Table
          variant="nested"
          data={groups.flatMap(({ label, include }) => [
            { label, period: 'Before', values: before.filter((_, i) => include(i)) },
            { label, period: 'After', values: after.filter((_, i) => include(i)) },
          ])}
          getRowKey={row => row.label + row.period}
          columns={[
            {
              header: 'Slots',
              accessor: row => (
                <div className="flex flex-col">
                  <span className="text-xs sm:text-sm">{row.label}</span>
                  <span className="text-xs text-muted">{row.period} Gloas</span>
                </div>
              ),
            },
            { header: 'Missed', accessor: row => rate(row.values, 'missed') },
            {
              header: 'Empty',
              accessor: row =>
                row.period === 'Before' ? <span className="text-muted">N/A</span> : rate(row.values, 'empty'),
            },
            { header: 'Full', accessor: row => rate(row.values, 'full') },
          ]}
        />
      )}
    </Card>
  );
}
