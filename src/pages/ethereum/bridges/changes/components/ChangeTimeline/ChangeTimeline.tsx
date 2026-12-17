import type { JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Badge } from '@/components/Elements/Badge';
import { Card } from '@/components/Layout/Card';
import { Disclosure } from '@/components/Layout/Disclosure';
import { truncateAddress } from '@/utils/ethereum';
import { formatDayLabel, toUtcDate } from '@/utils/time';
import { CHANGE_TYPES } from '@/pages/ethereum/bridges/constants';
import { chainName } from '@/pages/ethereum/bridges/utils/bridges';
import type { ChangeEvent } from '@/pages/ethereum/bridges/changes/utils/changes';

import type { ChangeTimelineProps } from './ChangeTimeline.types';

const columns: DataTableColumn<ChangeEvent>[] = [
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
    cell: ({ row }) => (
      <div className="flex min-w-0 flex-col gap-1.5 whitespace-normal">
        <div className="flex flex-wrap gap-1.5">
          {row.original.chains.map(chain => (
            <Badge key={chain} color="blue" variant="flat" size="small">
              {chainName(chain)}
            </Badge>
          ))}
          {row.original.types.map(type => (
            <Badge key={type} variant="border" size="small">
              {CHANGE_TYPES[type]}
            </Badge>
          ))}
        </div>
        <p className="text-sm text-foreground">{row.original.sentence}</p>
        {row.original.details && (
          <Disclosure
            title={`Each change (${row.original.details.length})`}
            panelClassName="mb-1 border border-border bg-surface px-3 py-2"
          >
            <ul className="flex list-disc flex-col gap-1 pl-4 text-sm text-foreground">
              {row.original.details.map(detail => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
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
    ),
  },
];

/** Contract changes, one row per transaction: the day, the chains and kinds of change, a plain sentence and its link */
export function ChangeTimeline({ events, emptyMessage }: ChangeTimelineProps): JSX.Element {
  return (
    <Card title="Changes" subtitle="Last 90 days" allowContentOverflow>
      <DataTable
        data={events}
        columns={columns}
        pageSize={25}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={event => `${event.transactionHash}-${event.types.join(',')}`}
        emptyMessage={emptyMessage}
      />
    </Card>
  );
}
