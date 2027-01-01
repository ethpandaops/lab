import { type JSX, useMemo, useState } from 'react';
import type { SortingState } from '@tanstack/react-table';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { RESOURCE_COLORS } from '@/pages/ethereum/execution/gas-profiler/utils/resourceGas';
import type { OpcodeResourceRow } from '@/pages/ethereum/execution/gas-profiler/utils/resourceGas';

export interface ResourceGasTableProps {
  /** Per-opcode resource attribution rows */
  rows: OpcodeResourceRow[];
  /** Changes with what the rows were picked by, which sends the table back to its first page */
  resetKey?: string;
  /** Rows a page shows at first */
  pageSize?: number;
  /** Whether data is loading */
  loading?: boolean;
}

type ResourceField = 'compute' | 'memory' | 'addressAccess' | 'stateGrowth' | 'history' | 'bloomTopics' | 'blockSize';

const ALL_RESOURCE_COLUMNS: { field: ResourceField; label: string; color: string }[] = [
  { field: 'compute', label: 'Compute', color: RESOURCE_COLORS.Compute },
  { field: 'memory', label: 'Memory', color: RESOURCE_COLORS.Memory },
  { field: 'addressAccess', label: 'Addr Access', color: RESOURCE_COLORS['Address Access'] },
  { field: 'stateGrowth', label: 'State Growth', color: RESOURCE_COLORS['State Growth'] },
  { field: 'history', label: 'History', color: RESOURCE_COLORS.History },
  { field: 'bloomTopics', label: 'Bloom', color: RESOURCE_COLORS['Bloom Topics'] },
  { field: 'blockSize', label: 'Block Size', color: RESOURCE_COLORS['Block Size'] },
];

/**
 * Format gas value with comma separators
 */
function formatGas(value: number): string {
  if (value === 0) return '\u2013';
  return value.toLocaleString();
}

/**
 * Per-opcode resource gas attribution, sortable and searchable by opcode, a page at a time.
 */
export function ResourceGasTable({
  rows,
  resetKey,
  pageSize = 25,
  loading = false,
}: ResourceGasTableProps): JSX.Element {
  const [sorting, setSorting] = useState<SortingState>([{ id: 'totalGas', desc: true }]);
  const columns = useMemo<DataTableColumn<OpcodeResourceRow>[]>(
    () => [
      {
        id: 'opcode',
        header: 'Opcode',
        accessorKey: 'opcode',
        meta: { cellClassName: 'font-mono text-foreground' },
      },
      {
        id: 'count',
        header: 'Count',
        accessorKey: 'count',
        enableGlobalFilter: false,
        cell: ({ row }) => row.original.count.toLocaleString(),
        meta: { cellClassName: 'font-mono text-muted' },
      },
      {
        id: 'totalGas',
        header: 'Total Gas',
        accessorKey: 'totalGas',
        enableGlobalFilter: false,
        cell: ({ row }) => row.original.totalGas.toLocaleString(),
        meta: { cellClassName: 'font-mono text-foreground' },
      },
      ...ALL_RESOURCE_COLUMNS.filter(col => rows.some(row => row[col.field] > 0)).map(
        (col): DataTableColumn<OpcodeResourceRow> => ({
          id: col.field,
          accessorKey: col.field,
          enableGlobalFilter: false,
          header: () => (
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded-full" style={{ backgroundColor: col.color }} />
              {col.label}
            </span>
          ),
          cell: ({ row }) => formatGas(row.original[col.field]),
          meta: { cellClassName: 'font-mono text-muted' },
        })
      ),
    ],
    [rows]
  );

  if (loading) {
    return (
      <Card>
        <LoadingContainer className="h-48 rounded-xs" />
      </Card>
    );
  }

  if (rows.length === 0) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm text-muted">No per-opcode resource data available</p>
      </Card>
    );
  }

  return (
    <Card title="Gas by opcode">
      <DataTable
        data={rows}
        columns={columns}
        pageSize={pageSize}
        resetKey={resetKey}
        sorting={sorting}
        onSortingChange={setSorting}
        getRowId={row => row.opcode}
        hideColumnVisibility
      />
    </Card>
  );
}
