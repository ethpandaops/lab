import { type JSX, useMemo, useState } from 'react';
import type { SortingState } from '@tanstack/react-table';
import clsx from 'clsx';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import type { ContractInteractionsTableProps, ContractInteractionItem } from './ContractInteractionsTable.types';
import { ContractStorageButton } from '@/pages/ethereum/execution/gas-profiler/components/ContractStorageButton';

/**
 * Truncate address for display
 */
function truncateAddress(address: string | null): string {
  if (!address) return '—';
  if (address === 'unknown') return '(Unknown)';
  return `${address.slice(0, 10)}...${address.slice(-8)}`;
}

/**
 * Get call type badge styling
 */
function getCallTypeStyles(callType: string): { bg: string; text: string } {
  switch (callType) {
    case 'CREATE':
      return { bg: 'bg-data-orange-10', text: 'text-data-orange' };
    case 'CREATE2':
      return { bg: 'bg-warning-10', text: 'text-warning' };
    case 'DELEGATECALL':
      return { bg: 'bg-data-purple-10', text: 'text-data-purple' };
    case 'STATICCALL':
      return { bg: 'bg-data-cyan-10', text: 'text-data-cyan' };
    case 'CALL':
    default:
      return { bg: 'bg-data-blue-10', text: 'text-data-blue' };
  }
}

/**
 * Contracts called in a block, by gas or by calls, a page at a time. Used on the gas profiler's block page.
 */
export function ContractInteractionsTable({
  contracts,
  resetKey,
  totalGas,
  onContractClick,
  percentLabel = '% of Total',
  pageSize = 10,
}: ContractInteractionsTableProps): JSX.Element {
  const [sorting, setSorting] = useState<SortingState>([{ id: 'gas', desc: true }]);

  const columns = useMemo<DataTableColumn<ContractInteractionItem>[]>(
    () => [
      {
        id: 'contract',
        header: 'Contract',
        enableSorting: false,
        cell: ({ row }) => {
          const contract = row.original;
          const label = (
            <>
              {contract.name && <span className="font-medium text-foreground">{contract.name}</span>}
              <span className="font-mono text-xs text-muted">{truncateAddress(contract.address)}</span>
            </>
          );
          return onContractClick ? (
            <button
              onClick={() => onContractClick(contract)}
              className="flex items-center gap-1.5 text-left hover:underline"
            >
              {label}
            </button>
          ) : (
            <div className="flex items-center gap-1.5">{label}</div>
          );
        },
      },
      {
        id: 'gas',
        header: 'Gas',
        accessorKey: 'gas',
        sortDescFirst: true,
        cell: ({ row }) => row.original.gas.toLocaleString(),
        meta: { cellClassName: 'font-mono text-foreground' },
      },
      {
        id: 'share',
        header: percentLabel,
        enableSorting: false,
        cell: ({ row }) => {
          const pct = totalGas > 0 ? (row.original.gas / totalGas) * 100 : 0;
          return (
            <div className="flex items-center gap-2">
              <div className="h-1.5 w-10 overflow-hidden rounded-full bg-border">
                <div className="h-full bg-primary" style={{ width: `${Math.min(pct, 100)}%` }} />
              </div>
              <span className="w-12 text-xs text-muted">{pct.toFixed(1)}%</span>
            </div>
          );
        },
      },
      {
        id: 'calls',
        header: 'Calls',
        accessorKey: 'callCount',
        sortDescFirst: true,
        cell: ({ row }) => row.original.callCount.toLocaleString(),
        meta: { cellClassName: 'font-mono text-muted' },
      },
      {
        id: 'callTypes',
        header: 'Call Types',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.callTypes.map(ct => {
              const styles = getCallTypeStyles(ct);
              return (
                <span key={ct} className={clsx('rounded-xs px-1.5 py-0.5 text-xs font-medium', styles.bg, styles.text)}>
                  {ct}
                </span>
              );
            })}
          </div>
        ),
      },
      {
        id: 'storage',
        header: '',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.address && row.original.address !== 'unknown' ? (
            <ContractStorageButton address={row.original.address} size="sm" />
          ) : null,
      },
    ],
    [onContractClick, percentLabel, totalGas]
  );

  return (
    <DataTable
      data={contracts}
      columns={columns}
      pageSize={pageSize}
      resetKey={resetKey}
      sorting={sorting}
      onSortingChange={setSorting}
      getRowId={row => row.address}
      emptyMessage="No contract interactions"
      hideGlobalFilter
      hideColumnVisibility
    />
  );
}
