import type { JSX } from 'react';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Slot } from '@/components/Ethereum/Slot';
import { useNetwork } from '@/hooks/useNetwork';
import { usePayloadOutcomes } from '@/hooks/usePayloadOutcomes';
import { getForkForSlot, isForkAtOrAfter, SLOTS_PER_EPOCH } from '@/utils/beacon';
import type { EpochOutcomesProps } from './EpochOutcomes.types';

/** Keep the position of every slot, including ones without a finalized outcome yet. */
export function EpochOutcomes({ startSlot }: EpochOutcomesProps): JSX.Element | null {
  const { currentNetwork } = useNetwork();
  const enabled = isForkAtOrAfter(getForkForSlot(startSlot, currentNetwork), 'gloas');
  const query = usePayloadOutcomes(startSlot, SLOTS_PER_EPOCH, enabled);
  if (!enabled) return null;
  const rows = new Map(query.data?.map(row => [row.slot, row.payload_outcome]));
  return (
    <Card title="Final slot outcomes">
      {query.isLoading ? (
        <LoadingContainer className="h-44 rounded-sm" />
      ) : query.isError ? (
        <p role="alert">Couldn’t load slot outcomes.</p>
      ) : !rows.size ? (
        <p className="text-sm text-muted">No finalized outcomes for this epoch yet.</p>
      ) : (
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8 xl:grid-cols-16">
          {Array.from({ length: SLOTS_PER_EPOCH }, (_, index) => {
            const slot = startSlot + index;
            const outcome = rows.get(slot);
            const color =
              outcome === 'full'
                ? 'text-success'
                : outcome === 'empty'
                  ? 'text-warning'
                  : outcome === 'missed'
                    ? 'text-danger'
                    : 'text-muted';
            return (
              <div
                key={slot}
                className="flex flex-col items-center gap-1 rounded-sm bg-panel py-2 text-xs tabular-nums"
              >
                <Slot slot={slot} />
                <span className={color}>{outcome ?? 'Pending'}</span>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
