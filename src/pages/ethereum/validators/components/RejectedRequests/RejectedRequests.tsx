import type { JSX } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fctExecutionRequestOutcomeServiceList } from '@/api/sdk.gen';
import type { FctExecutionRequestOutcome } from '@/api/types.gen';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Timestamp } from '@/components/DataDisplay/Timestamp';
import { Slot } from '@/components/Ethereum/Slot';
import { useTableBounds } from '@/hooks/useBounds';
import { useNetwork } from '@/hooks/useNetwork';
import { TableCard } from '@/pages/ethereum/validators/components/TableCard';
import {
  REQUEST_TYPE_SINGULAR,
  rejectionReasonLabel,
  type RequestType,
} from '@/pages/ethereum/validators/utils/execution-requests';
import { fetchAllPages } from '@/utils/api-pagination';

interface RejectedRequest extends FctExecutionRequestOutcome {
  /** The inspected validator the request named: the validator itself, or a consolidation's target */
  inspected: number;
  asTarget: boolean;
}

interface RejectedRequestsProps {
  indices: number[];
  /** Range start (unix seconds) */
  from: number;
  /** Exclusive end (unix seconds) */
  end: number;
}

const read = (query: Record<string, unknown>, signal: AbortSignal): Promise<FctExecutionRequestOutcome[]> =>
  fetchAllPages<FctExecutionRequestOutcome>(
    fctExecutionRequestOutcomeServiceList,
    { query: { ...query, order_by: 'slot_start_date_time DESC, request_type, position_in_block', page_size: 10_000 } },
    'fct_execution_request_outcome',
    signal
  );

/**
 * Exit, withdrawal and consolidation requests naming the validators that the beacon chain ignored, with the first
 * check each failed, newest first. Includes consolidations onto them. Renders nothing when there are none, or before
 * the network has outcome data.
 */
export function RejectedRequests({ indices, from, end }: RejectedRequestsProps): JSX.Element | null {
  const { currentNetwork } = useNetwork();
  const bounds = useTableBounds('fct_execution_request_outcome');
  const start = bounds.data ? Math.max(from, bounds.data.min) : from;
  const values = indices.join(',');
  const { data } = useQuery({
    queryKey: ['validators', 'rejected-requests', currentNetwork?.name, values, start, end],
    queryFn: async ({ signal }): Promise<RejectedRequest[]> => {
      const range = { slot_start_date_time_gte: start, slot_start_date_time_lt: end, status_eq: 'rejected' };
      const [named, targeted] = await Promise.all([
        read({ ...range, validator_index_in_values: values }, signal),
        read({ ...range, request_type_eq: 'consolidation', target_validator_index_in_values: values }, signal),
      ]);
      const rows = new Map<string, RejectedRequest>();
      for (const [list, asTarget] of [
        [named, false],
        [targeted, true],
      ] as const) {
        for (const row of list) {
          const inspected = (asTarget ? row.target_validator_index : row.validator_index) ?? 0;
          rows.set(`${row.slot_start_date_time}:${row.request_type}:${row.position_in_block}:${inspected}`, {
            ...row,
            inspected,
            asTarget,
          });
        }
      }
      return [...rows.values()].sort(
        (a, b) => (b.slot_start_date_time ?? 0) - (a.slot_start_date_time ?? 0) || (a.slot ?? 0) - (b.slot ?? 0)
      );
    },
    enabled: !!currentNetwork && indices.length > 0 && !!bounds.data && start < end,
    placeholderData: keepPreviousData,
  });

  if (!data?.length) return null;

  const columns: DataTableColumn<RejectedRequest>[] = [
    {
      id: 'slot',
      header: 'Slot',
      cell: ({ row }) => <Slot slot={row.original.slot ?? 0} />,
      meta: { cellClassName: 'text-foreground tabular-nums' },
    },
    {
      id: 'time',
      header: 'Time',
      cell: ({ row }) => <Timestamp timestamp={row.original.slot_start_date_time ?? 0} className="text-xs" />,
      meta: { columnClassName: 'hidden sm:table-cell' },
    },
    ...(indices.length > 1
      ? [
          {
            id: 'validator',
            header: 'Validator',
            cell: ({ row }) => row.original.inspected,
            meta: { cellClassName: 'text-foreground tabular-nums' },
          } satisfies DataTableColumn<RejectedRequest>,
        ]
      : []),
    {
      id: 'request',
      header: 'Request',
      cell: ({ row }) => {
        const label = REQUEST_TYPE_SINGULAR[row.original.request_type as RequestType] ?? row.original.request_type;
        return row.original.asTarget ? `${label} onto it` : label;
      },
      meta: { cellClassName: 'text-foreground' },
    },
    {
      id: 'reason',
      header: 'Reason',
      cell: ({ row }) => rejectionReasonLabel(row.original.rejection_reason ?? ''),
      meta: { cellClassName: 'text-foreground' },
    },
    {
      id: 'sender',
      header: 'Sender',
      cell: ({ row }) => {
        const address = row.original.source_address;
        if (!address) return '—';
        return (
          <span className="font-mono" title={address}>
            {address.slice(0, 8)}…{address.slice(-6)}
          </span>
        );
      },
      meta: { columnClassName: 'hidden md:table-cell' },
    },
  ];

  return (
    <TableCard title="Requests that didn't take effect">
      <DataTable
        data={data}
        columns={columns.map(c => ({ ...c, enableSorting: false }))}
        pageSize={10}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={r => `${r.slot_start_date_time}:${r.request_type}:${r.position_in_block}:${r.inspected}`}
      />
    </TableCard>
  );
}
