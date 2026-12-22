import type { JSX, ReactNode } from 'react';
import clsx from 'clsx';

import type { FctBlockAccessListDaily, IntBlockAccessListParallelism } from '@/api/types.gen';
import { Card } from '@/components/Layout/Card';
import { ItemsBar } from '@/pages/ethereum/execution/block-access-lists/components/ItemsBar';
import { ITEM_PARTS, type ItemCounts } from '@/pages/ethereum/execution/block-access-lists/utils/item-parts';
import { averageList, formatPercent } from '@/pages/ethereum/execution/block-access-lists/utils/access-lists';

const total = (counts: ItemCounts): number => counts.accounts + counts.slotsRead + counts.slotsChanged;
const count = (value: number): string => Math.round(value).toLocaleString('en-US');

/** What the block's access list holds, against the average block of its day */
export function SlotAccessListCard({
  block,
  day,
  footer,
}: {
  block: IntBlockAccessListParallelism;
  day: FctBlockAccessListDaily | undefined;
  footer?: ReactNode;
}): JSX.Element {
  const counts: ItemCounts = {
    accounts: block.account_count ?? 0,
    slotsRead: block.storage_read_count ?? 0,
    slotsChanged: block.storage_slot_changed_count ?? 0,
  };
  const average = day ? averageList([day]) : null;
  const max = Math.max(total(counts), average ? total(average) : 0);

  return (
    <Card
      title={`${count(block.bal_items ?? 0)} items in the access list`}
      subtitle={`${formatPercent((block.bal_item_limit_used ?? 0) * 100)} of the cap of ${count(block.bal_item_limit ?? 0)}`}
      footer={footer}
      className="flex flex-col"
    >
      <table className="w-full text-right text-sm tabular-nums">
        <thead>
          <tr className="text-xs text-muted *:pb-2 *:pl-2 *:font-medium *:first:pl-0 *:first:text-left">
            <th scope="col">Items</th>
            <th scope="col">This block</th>
            {average && <th scope="col">Day&apos;s average</th>}
          </tr>
        </thead>
        <tbody>
          {ITEM_PARTS.map(part => (
            <tr key={part.key} className="border-t border-border *:py-2 *:pl-2 *:first:pl-0 *:first:text-left">
              <th scope="row" className="font-normal text-muted">
                <span className="flex items-center gap-2">
                  <span aria-hidden className={clsx('size-2.5 shrink-0 rounded-2xs', part.className)} />
                  {part.label}
                </span>
              </th>
              <td className="text-foreground">{count(counts[part.key])}</td>
              {average && <td className="text-muted">{count(average[part.key])}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 flex flex-col gap-1.5">
        <ItemsBar counts={counts} max={max} />
        {average && <ItemsBar counts={average} max={max} muted />}
      </div>
    </Card>
  );
}
