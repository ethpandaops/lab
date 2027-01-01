import { Fragment, type JSX, type ReactNode, use, useMemo, useState } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  type ColumnFiltersState,
  type SortingState,
  type VisibilityState,
  type PaginationState,
} from '@tanstack/react-table';
import { ChevronUpIcon, ChevronDownIcon } from '@heroicons/react/20/solid';
import clsx from 'clsx';
import type { DataTableProps, DataTableColumnMeta } from './DataTable.types';
import { ColumnFilter } from './components/ColumnFilter';
import { TableScroller } from './components/TableScroller';
import { TableToolbar } from './components/TableToolbar';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { NetworkContext } from '@/contexts/NetworkContext';
import { Input } from '@/components/Forms/Input';
import { MagnifyingGlassIcon } from '@heroicons/react/20/solid';

/** The loading state's placeholder rows, which carry no data, only their place in the table */
const LOADING_ROWS = ['loading-1', 'loading-2', 'loading-3', 'loading-4', 'loading-5'];

/**
 * A header or cell. Called, not mounted as a component, so a column definition made anew on a render doesn't throw away
 * what is open in its cells.
 */
function renderTemplate<TContext extends object>(
  template: string | ((context: TContext) => ReactNode) | undefined,
  context: TContext
): ReactNode {
  return typeof template === 'function' ? template(context) : template;
}

export function DataTable<TData>({
  data,
  columns,
  isLoading = false,
  // Pagination
  pageSize: controlledPageSize,
  pageIndex: controlledPageIndex,
  pageCount: controlledPageCount,
  resetKey,
  onPaginationChange,
  // Filtering
  columnFilters: controlledColumnFilters,
  onColumnFiltersChange,
  globalFilter: controlledGlobalFilter,
  onGlobalFilterChange,
  // Sorting
  sorting: controlledSorting,
  onSortingChange,
  // Column visibility
  columnVisibility: controlledColumnVisibility,
  onColumnVisibilityChange,
  // Row actions
  onRowClick,
  getRowId,
  getRowClassName,
  renderExpandedRow,
  // Manual mode
  manualPagination = false,
  manualFiltering = false,
  manualSorting = false,
  // For cursor-based pagination
  hasNextPage,
  // Appearance
  emptyMessage = 'No data available',
  title,
  description,
  // Toolbar options
  hideGlobalFilter = false,
  hideColumnVisibility = false,
  // Pagination position
  paginationPosition = 'bottom',
  density = 'compact',
  scrollCue = false,
}: DataTableProps<TData>): JSX.Element {
  const comfortable = density === 'comfortable';
  const gap = comfortable
    ? { left: 'pl-3', right: 'pr-3', both: 'px-3' }
    : { left: 'pl-2', right: 'pr-2', both: 'px-2' };
  // Internal state (used when not controlled)
  const [internalPagination, setInternalPagination] = useState<PaginationState>({
    pageIndex: controlledPageIndex ?? 0,
    pageSize: controlledPageSize ?? 10,
  });
  const [internalColumnFilters, setInternalColumnFilters] = useState<ColumnFiltersState>(controlledColumnFilters ?? []);
  const [internalGlobalFilter, setInternalGlobalFilter] = useState<string>(controlledGlobalFilter ?? '');
  const [internalSorting, setInternalSorting] = useState<SortingState>(controlledSorting ?? []);
  const [internalColumnVisibility, setInternalColumnVisibility] = useState<VisibilityState>(
    controlledColumnVisibility ?? {}
  );

  // Use controlled state if provided, otherwise use internal state
  const pagination = useMemo(
    () =>
      controlledPageIndex !== undefined && controlledPageSize !== undefined
        ? { pageIndex: controlledPageIndex, pageSize: controlledPageSize }
        : internalPagination,
    [controlledPageIndex, controlledPageSize, internalPagination]
  );

  const columnFilters = controlledColumnFilters ?? internalColumnFilters;
  const globalFilter = controlledGlobalFilter ?? internalGlobalFilter;
  const sorting = controlledSorting ?? internalSorting;
  const columnVisibility = controlledColumnVisibility ?? internalColumnVisibility;

  // Handle state changes
  const handlePaginationChange = (updater: PaginationState | ((old: PaginationState) => PaginationState)): void => {
    const newPagination = typeof updater === 'function' ? updater(pagination) : updater;
    if (onPaginationChange) {
      onPaginationChange(newPagination.pageIndex, newPagination.pageSize);
    } else {
      setInternalPagination(newPagination);
    }
  };

  const handleColumnFiltersChange = (
    updater: ColumnFiltersState | ((old: ColumnFiltersState) => ColumnFiltersState)
  ): void => {
    const newFilters = typeof updater === 'function' ? updater(columnFilters) : updater;
    if (onColumnFiltersChange) {
      onColumnFiltersChange(newFilters);
    } else {
      setInternalColumnFilters(newFilters);
    }
  };

  const handleGlobalFilterChange = (updater: string | ((old: string) => string)): void => {
    const newFilter = typeof updater === 'function' ? updater(globalFilter) : updater;
    if (onGlobalFilterChange) {
      onGlobalFilterChange(newFilter);
    } else {
      setInternalGlobalFilter(newFilter);
    }
  };

  const handleSortingChange = (updater: SortingState | ((old: SortingState) => SortingState)): void => {
    const newSorting = typeof updater === 'function' ? updater(sorting) : updater;
    if (onSortingChange) {
      onSortingChange(newSorting);
    } else {
      setInternalSorting(newSorting);
    }
  };

  const handleColumnVisibilityChange = (
    updater: VisibilityState | ((old: VisibilityState) => VisibilityState)
  ): void => {
    const newVisibility = typeof updater === 'function' ? updater(columnVisibility) : updater;
    if (onColumnVisibilityChange) {
      onColumnVisibilityChange(newVisibility);
    } else {
      setInternalColumnVisibility(newVisibility);
    }
  };

  // Initialize table
  const table = useReactTable({
    data,
    // Cast columns to the expected type - our DataTableColumn extends ColumnDef with custom meta
    columns: columns as Parameters<typeof useReactTable<TData>>[0]['columns'],
    // State
    state: {
      pagination,
      columnFilters,
      globalFilter,
      sorting,
      columnVisibility,
    },
    // State handlers
    onPaginationChange: handlePaginationChange,
    autoResetPageIndex: false,
    onColumnFiltersChange: handleColumnFiltersChange,
    onGlobalFilterChange: handleGlobalFilterChange,
    onSortingChange: handleSortingChange,
    onColumnVisibilityChange: handleColumnVisibilityChange,
    // Row model
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: manualFiltering ? undefined : getFilteredRowModel(),
    getPaginationRowModel: manualPagination ? undefined : getPaginationRowModel(),
    getSortedRowModel: manualSorting ? undefined : getSortedRowModel(),
    // Manual control
    manualPagination,
    manualFiltering,
    manualSorting,
    pageCount: controlledPageCount,
    // Row ID
    getRowId: getRowId as ((row: TData, index: number) => string) | undefined,
    // Enable features
    enableColumnFilters: true,
    enableGlobalFilter: true,
    enableSorting: true,
  });

  // A table that pages its own rows keeps its page when they change. It goes back to the first one when the reader
  // searches, filters, sorts or switches network, and to the last one when its page no longer exists.
  const network = use(NetworkContext)?.currentNetwork?.name;
  const view = JSON.stringify([network, resetKey, columnFilters, globalFilter, sorting]);
  const [pagedView, setPagedView] = useState(view);
  const lastPage = table.getPageCount() - 1;
  if (!manualPagination) {
    if (view !== pagedView) {
      setPagedView(view);
      setInternalPagination({ ...internalPagination, pageIndex: 0 });
    } else if (!isLoading && lastPage >= 0 && internalPagination.pageIndex > lastPage) {
      setInternalPagination({ ...internalPagination, pageIndex: lastPage });
    }
  }

  // Check if any column has filters enabled
  const hasFilterableColumns = columns.some(col => col.meta?.filterType);

  return (
    <div
      className={clsx(
        'group/datatable w-full data-table-inset',
        // Inside a Card body: flush to the card edges, with edge columns on the card's inset so they
        // line up with the card title
        'in-data-[slot=card-body]:mx-card-bleed in-data-[slot=card-body]:w-auto',
        'in-data-[slot=card-body]:inset-from-card',
        'in-data-[slot=card-body]:first:mt-card-bleed in-data-[slot=card-body]:last:mb-card-bleed'
      )}
    >
      {/* Header section */}
      {(title || description) && (
        <div className="mb-4 px-toolbar-inset">
          <div className="sm:flex sm:items-center sm:justify-between">
            <div className="sm:flex-auto">
              {title && <h2 className="text-sm/6 font-semibold text-foreground">{title}</h2>}
              {description && <p className="mt-2 text-sm/6 text-muted">{description}</p>}
            </div>
          </div>
        </div>
      )}

      {/* Global search (if enabled) */}
      {!hideGlobalFilter && (
        <div className="mb-4 px-toolbar-inset">
          <div className="sm:max-w-xs">
            <Input size="sm">
              <Input.Leading>
                <MagnifyingGlassIcon />
              </Input.Leading>
              <Input.Field
                type="text"
                value={globalFilter}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleGlobalFilterChange(e.target.value)}
                placeholder="Search..."
              />
            </Input>
          </div>
        </div>
      )}

      {/* Table container with unified toolbar */}
      <div
        className={clsx(
          'overflow-hidden border-y border-border',
          // The card's own edge and header rule replace these borders
          'in-data-[slot=card-body]:border-b-0 in-data-[slot=card-body]:group-first/datatable:border-t-0'
        )}
      >
        {/* Unified toolbar (top) - columns + pagination */}
        {!isLoading &&
          table.getRowModel().rows.length > 0 &&
          (paginationPosition === 'top' || paginationPosition === 'both') && (
            <TableToolbar
              table={table}
              hideColumnVisibility={hideColumnVisibility}
              position="top"
              hasNextPage={hasNextPage}
            />
          )}
        <TableScroller cue={scrollCue}>
          <table className="min-w-full divide-y divide-border">
            {/* Table head */}
            <thead className="bg-surface">
              {table.getHeaderGroups().map(headerGroup => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header, headerIndex) => {
                    const canSort = header.column.getCanSort();
                    const isSorted = header.column.getIsSorted();

                    return (
                      <th
                        key={header.id}
                        scope="col"
                        style={{ width: header.getSize() !== 150 ? header.getSize() : undefined }}
                        className={clsx(
                          'text-left text-xs font-medium whitespace-nowrap text-muted',
                          comfortable ? 'py-2.5' : 'py-1.5',
                          headerIndex === 0
                            ? `${gap.right} pl-table-inset`
                            : headerIndex === headerGroup.headers.length - 1
                              ? `pr-table-inset ${gap.left}`
                              : gap.both,
                          (header.column.columnDef.meta as DataTableColumnMeta | undefined)?.columnClassName
                        )}
                      >
                        <div className="flex flex-col gap-2">
                          {/* Header content with sort */}
                          <div className="flex items-center gap-2">
                            {canSort ? (
                              <button
                                onClick={header.column.getToggleSortingHandler()}
                                className={clsx(
                                  'group flex items-center gap-1 transition-colors select-none hover:text-foreground',
                                  isSorted && 'text-foreground'
                                )}
                              >
                                {renderTemplate(header.column.columnDef.header, header.getContext())}
                                {/* Direction shows once sorted; unsorted columns hint on hover */}
                                {isSorted === 'asc' ? (
                                  <ChevronUpIcon className="size-3.5" />
                                ) : isSorted === 'desc' ? (
                                  <ChevronDownIcon className="size-3.5" />
                                ) : (
                                  <ChevronDownIcon className="size-3.5 opacity-0 transition-opacity group-hover:opacity-60" />
                                )}
                              </button>
                            ) : (
                              renderTemplate(header.column.columnDef.header, header.getContext())
                            )}
                          </div>

                          {/* Column filter */}
                          {hasFilterableColumns && header.column.getCanFilter() && (
                            <ColumnFilter column={header.column} />
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>

            {/* Table body */}
            <tbody className="divide-y divide-border bg-surface">
              {isLoading ? (
                // Loading state
                <tr>
                  <td colSpan={columns.length} className="py-8">
                    <div className="flex flex-col gap-2">
                      {LOADING_ROWS.map(row => (
                        <LoadingContainer key={row} className="h-12 w-full" />
                      ))}
                    </div>
                  </td>
                </tr>
              ) : table.getRowModel().rows.length === 0 ? (
                // Empty state
                <tr>
                  <td colSpan={columns.length} className="py-12 text-center">
                    <p className="text-sm text-muted">{emptyMessage}</p>
                  </td>
                </tr>
              ) : (
                // Data rows
                table.getRowModel().rows.map(row => {
                  const expanded = renderExpandedRow?.(row.original, row.id) ?? null;
                  return (
                    <Fragment key={row.id}>
                      <tr
                        onClick={() => onRowClick?.(row.original)}
                        className={clsx(
                          'transition-colors',
                          onRowClick && 'cursor-pointer hover:bg-background',
                          getRowClassName?.(row.original, row.id)
                        )}
                      >
                        {row.getVisibleCells().map((cell, cellIndex) => (
                          <td
                            key={cell.id}
                            style={{ width: cell.column.getSize() !== 150 ? cell.column.getSize() : undefined }}
                            className={clsx(
                              'whitespace-nowrap tabular-nums',
                              comfortable ? 'py-2.5 text-sm' : 'py-1.5 text-xs',
                              cellIndex === 0
                                ? `${gap.right} pl-table-inset`
                                : cellIndex === row.getVisibleCells().length - 1
                                  ? `pr-table-inset ${gap.left}`
                                  : gap.both,
                              (cell.column.columnDef.meta as DataTableColumnMeta | undefined)?.cellClassName ||
                                'text-muted',
                              (cell.column.columnDef.meta as DataTableColumnMeta | undefined)?.columnClassName
                            )}
                          >
                            {renderTemplate(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        ))}
                      </tr>
                      {expanded !== null && (
                        <tr className="bg-background-50">
                          <td colSpan={row.getVisibleCells().length} className="px-table-inset py-3">
                            {expanded}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </TableScroller>

        {/* Unified toolbar (bottom) - columns + pagination */}
        {!isLoading &&
          table.getRowModel().rows.length > 0 &&
          (paginationPosition === 'bottom' || paginationPosition === 'both') && (
            <TableToolbar
              table={table}
              hideColumnVisibility={hideColumnVisibility}
              position="bottom"
              hasNextPage={hasNextPage}
            />
          )}
      </div>
    </div>
  );
}
