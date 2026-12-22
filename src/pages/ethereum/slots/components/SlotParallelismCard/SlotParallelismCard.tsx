import type { JSX, ReactNode } from 'react';
import clsx from 'clsx';

import type { IntBlockAccessListParallelism } from '@/api/types.gen';
import { Card } from '@/components/Layout/Card';
import { formatCeiling, formatPercent } from '@/pages/ethereum/execution/block-access-lists/utils/access-lists';

/** How far the block could run in parallel, and how many of its transactions overlap an earlier one */
export function SlotParallelismCard({
  block,
  footer,
}: {
  block: IntBlockAccessListParallelism;
  footer?: ReactNode;
}): JSX.Element {
  const transactions = block.transaction_count ?? 0;
  const overlapping = block.dependent_transaction_count ?? 0;
  const otherSenders = block.cross_sender_dependent_transaction_count ?? 0;
  const parts = [
    { label: 'No overlap', value: transactions - overlapping, className: 'bg-data-teal' },
    { label: "Overlap only their own sender's", value: overlapping - otherSenders, className: 'bg-data-violet' },
    { label: "Overlap another sender's", value: otherSenders, className: 'bg-data-orange' },
  ];
  const share = block.critical_path_share;

  return (
    <Card
      title={share ? `At most ${formatCeiling(1 / share)} faster in parallel` : 'Nothing to run in parallel'}
      subtitle={
        share
          ? `Largest transaction is ${formatPercent(share * 100)} of the execution gas`
          : 'The block has no transactions'
      }
      footer={footer}
      className="flex flex-col"
    >
      {transactions > 0 && (
        <>
          <dl className="flex flex-col text-sm">
            <div className="flex justify-between pb-2 text-xs font-medium text-muted">
              <dt>Writes, against earlier transactions</dt>
              <dd>Transactions</dd>
            </div>
            {parts.map(part => (
              <div key={part.label} className="flex items-baseline justify-between gap-4 border-t border-border py-2">
                <dt className="flex items-center gap-2 text-muted">
                  <span aria-hidden className={clsx('size-2.5 shrink-0 rounded-2xs', part.className)} />
                  {part.label}
                </dt>
                <dd className="text-foreground tabular-nums">{part.value.toLocaleString('en-US')}</dd>
              </div>
            ))}
          </dl>
          <div aria-hidden className="mt-3 flex h-3 overflow-hidden rounded-2xs">
            {parts.map(part => (
              <span
                key={part.label}
                className={part.className}
                style={{ width: `${(part.value / transactions) * 100}%` }}
              />
            ))}
          </div>
        </>
      )}
    </Card>
  );
}
