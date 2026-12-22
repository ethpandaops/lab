import type { JSX } from 'react';

import { Alert } from '@/components/Feedback/Alert';
import { useTableBounds } from '@/hooks/useBounds';
import { useRecipientRows } from '@/pages/ethereum/forks/hooks/useRecipientRows';
import { failingRecipients, forkWeek, recordedSpan } from '@/pages/ethereum/forks/utils/failing-recipients';
import { lastCompleteDays, type GlamsterdamActivation } from '@/utils/glamsterdam';

import { FailingRecipientsTable } from './FailingRecipientsTable';

/**
 * Where transactions run out of gas more since Glamsterdam repriced it: every recipient of a failed transaction in
 * the week either side of the fork. Renders nothing where the failures aren't recorded on both sides.
 */
export function FailingRecipients({
  activation,
  nowMs,
}: {
  activation: GlamsterdamActivation;
  nowMs: number;
}): JSX.Element | null {
  const bounds = useTableBounds('fct_transaction_out_of_gas_by_address_daily');
  const span = forkWeek(activation, lastCompleteDays(1, undefined, nowMs).to);
  const { rows, isLoading, error } = useRecipientRows(bounds.data ? span : null);

  if (error) {
    return (
      <Alert variant="error" title="Could not load failed transactions by recipient" description={error.message} />
    );
  }
  const covered = recordedSpan(rows, activation.day);
  if (!isLoading && !covered) return null;
  return (
    <FailingRecipientsTable
      recipients={covered ? failingRecipients(rows, covered, activation.day) : []}
      span={covered ?? span}
      isLoading={isLoading}
    />
  );
}
