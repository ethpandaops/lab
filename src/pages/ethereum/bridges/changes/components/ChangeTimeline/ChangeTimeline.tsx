import type { JSX } from 'react';
import { ShieldExclamationIcon } from '@heroicons/react/16/solid';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Badge, type BadgeColor } from '@/components/Elements/Badge';
import { Card } from '@/components/Layout/Card';
import { Disclosure } from '@/components/Layout/Disclosure';
import { truncateAddress } from '@/utils/ethereum';
import { formatDayLabel, toUtcDate } from '@/utils/time';
import { CHANGE_GROUPS, type ChangeGroup } from '@/pages/ethereum/bridges/constants';
import { ChainName } from '@/pages/ethereum/bridges/components/ChainName';
import type { ChangeEvent } from '@/pages/ethereum/bridges/changes/utils/changes';

import type { ChangeTimelineProps } from './ChangeTimeline.types';

const AFFECTS_FUNDS = 'can move funds, change which withdrawals pay out, or stop or restart them';

/** Each group's badge colour */
const GROUP_COLORS: Record<ChangeGroup, BadgeColor> = {
  pauses: 'orange',
  control: 'purple',
  upgrades: 'blue',
  proof: 'teal',
  setup: 'gray',
  apps: 'gray',
};

/** The table's columns; the group badge shows a picked group when the reader filtered by group */
const columnsFor = (picked: ChangeGroup[]): DataTableColumn<ChangeEvent>[] => [
  {
    id: 'date',
    header: 'Date',
    accessorKey: 'time',
    sortDescFirst: true,
    cell: ({ row }) => formatDayLabel(toUtcDate(row.original.time)),
    meta: { cellClassName: 'whitespace-nowrap tabular-nums align-top' },
  },
  {
    id: 'change',
    header: 'Change',
    enableSorting: false,
    cell: ({ row }) => {
      const main = row.original.groups.find(group => picked.includes(group)) ?? row.original.groups[0];
      const rest = row.original.groups.filter(group => group !== main);
      return (
        <div className="flex min-w-0 flex-col gap-1.5 whitespace-normal">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            {row.original.chains.map(chain => (
              <ChainName key={chain} chain={chain} className="text-sm font-medium text-foreground" />
            ))}
            {main && (
              <span className="inline-flex items-center gap-1">
                <Badge color={GROUP_COLORS[main]} variant="flat" size="small">
                  {CHANGE_GROUPS[main]}
                </Badge>
                {rest.length > 0 && (
                  <span className="text-xs text-muted">also {rest.map(group => CHANGE_GROUPS[group]).join(', ')}</span>
                )}
              </span>
            )}
            {row.original.affectsFunds && (
              <span className="inline-flex items-center gap-1 text-xs text-muted" title={AFFECTS_FUNDS}>
                <ShieldExclamationIcon className="size-3.5 text-warning" aria-hidden />
                Can affect funds
              </span>
            )}
          </div>
          <p className="text-sm text-foreground">{row.original.sentence}</p>
          {row.original.details && (
            <Disclosure title="Details" panelClassName="mb-1 border border-border bg-surface px-3 py-2">
              <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm text-foreground">
                {row.original.details.map(detail => (
                  <li key={detail}>{detail}</li>
                ))}
              </ol>
            </Disclosure>
          )}
          <a
            href={`https://etherscan.io/tx/${row.original.transactionHash}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-fit font-mono text-xs text-primary hover:underline"
          >
            {truncateAddress(row.original.transactionHash)}
          </a>
        </div>
      );
    },
  },
];

/** Contract changes, one row per transaction: the day, the chains and kinds of change, a plain sentence and its link */
export function ChangeTimeline({ events, resetKey, emptyMessage, picked }: ChangeTimelineProps): JSX.Element {
  return (
    <Card title="Contract changes" subtitle={`Last 90 days. Can affect funds: ${AFFECTS_FUNDS}`} allowContentOverflow>
      <DataTable
        data={events}
        columns={columnsFor(picked)}
        pageSize={25}
        resetKey={resetKey}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={event => `${event.transactionHash}-${event.groups.join(',')}`}
        emptyMessage={emptyMessage}
      />
    </Card>
  );
}
