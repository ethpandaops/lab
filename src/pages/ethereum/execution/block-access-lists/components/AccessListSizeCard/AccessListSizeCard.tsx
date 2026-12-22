import type { JSX } from 'react';
import clsx from 'clsx';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { ItemsBar } from '@/pages/ethereum/execution/block-access-lists/components/ItemsBar';
import type { AccessListRow, AccessListTimeline } from '@/pages/ethereum/execution/block-access-lists/types';
import { averageList, formatPercent } from '@/pages/ethereum/execution/block-access-lists/utils/access-lists';
import { ITEM_PARTS } from '@/pages/ethereum/execution/block-access-lists/utils/item-parts';
import { getDataVizColors } from '@/utils';

const count = (value: number): string => Math.round(value).toLocaleString('en-US');

/** What the average block's access list holds, over the range and by day or hour, and how much of its cap it uses */
export function AccessListSizeCard({
  rows,
  timeline: { axis, series, sparse },
}: {
  rows: AccessListRow[];
  timeline: AccessListTimeline;
}): JSX.Element {
  const { DATA_COLORS } = getDataVizColors();
  const list = averageList(rows);
  const largest = [...rows].sort((a, b) => (b.max_bal_items ?? 0) - (a.max_bal_items ?? 0))[0];
  const values = {
    accounts: (r: AccessListRow | undefined) => r?.avg_account_count ?? null,
    slotsRead: (r: AccessListRow | undefined) => r?.avg_storage_read_count ?? null,
    slotsChanged: (r: AccessListRow | undefined) => r?.avg_storage_slot_changed_count ?? null,
  };

  return (
    <PopoutCard
      title={
        list?.capPercent
          ? `The average access list uses ${formatPercent(list.capPercent)} of its cap`
          : 'What access lists hold'
      }
      headline
      subtitle="Each item is an address or a storage slot the block touches"
      anchorId="access-list-size"
      downloadFilename="block-access-list-size"
      modalSize="full"
    >
      {({ inModal }) => (
        <div className="grid gap-6 *:min-w-0 lg:grid-cols-3 lg:gap-8">
          {list && (
            <div className="flex flex-col gap-4 self-start">
              <ItemsBar counts={list} max={list.items} />
              <dl className="flex flex-col divide-y divide-border text-sm *:flex *:items-baseline *:justify-between *:gap-4 *:py-2">
                {ITEM_PARTS.map(part => (
                  <div key={part.key}>
                    <dt className="flex items-center gap-2 text-muted">
                      <span aria-hidden className={clsx('size-2.5 rounded-2xs', part.className)} />
                      {part.label}
                    </dt>
                    <dd className="text-foreground tabular-nums">{count(list[part.key])}</dd>
                  </div>
                ))}
                <div>
                  <dt className="font-semibold text-foreground">Items in the average list</dt>
                  <dd className="font-semibold text-foreground tabular-nums">{count(list.items)}</dd>
                </div>
                {largest?.max_bal_items !== undefined && (
                  <div>
                    <dt className="text-muted">Largest list</dt>
                    <dd className="text-right text-foreground tabular-nums">
                      <span className="block">{count(largest.max_bal_items)}</span>
                      <span className="block text-xs text-muted">
                        {formatPercent((largest.max_bal_item_limit_used ?? 0) * 100)} of its cap
                      </span>
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          )}
          <div className="lg:col-span-2">
            <MultiLineChart
              series={ITEM_PARTS.map(part => ({
                name: part.label,
                data: series(values[part.key]),
                color: DATA_COLORS[part.hue],
                stack: 'items',
                showArea: true,
                showSymbol: sparse,
              }))}
              xAxis={{ type: 'category', ...axis }}
              yAxis={{ name: 'Items in the average list', min: 0, valueDecimals: 0 }}
              height={inModal ? 480 : 260}
              showLegend
              legendPosition="top"
            />
          </div>
        </div>
      )}
    </PopoutCard>
  );
}
