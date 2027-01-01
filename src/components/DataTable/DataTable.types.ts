import type { ColumnDef, ColumnFiltersState, SortingState, VisibilityState } from '@tanstack/react-table';
import type { ReactNode } from 'react';

type FilterType = 'text' | 'select' | 'multi-select' | 'number-range' | 'date-range';

interface FilterOption {
  value: string;
  label: string;
  icon?: ReactNode;
}

export interface DataTableColumnMeta {
  filterType?: FilterType;
  filterOptions?: FilterOption[];
  filterPlaceholder?: string;
  headerIcon?: ReactNode;
  cellClassName?: string;
  /** Classes on the column's header and body cells alike, such as `hidden sm:table-cell` */
  columnClassName?: string;
  enableHiding?: boolean;
}

// Use type alias with intersection since ColumnDef is a union type and can't be extended by interface
export type DataTableColumn<TData> = ColumnDef<TData, unknown> & {
  meta?: DataTableColumnMeta;
};

export interface DataTableProps<TData> {
  data: TData[];
  columns: DataTableColumn<TData>[];
  isLoading?: boolean;
  // Pagination
  pageSize?: number;
  pageIndex?: number;
  pageCount?: number;
  /**
   * What the rows were picked by outside the table, such as a search, a filter or a range. The table keeps its page when
   * its data changes, and goes back to the first one when this does.
   */
  resetKey?: string;
  onPaginationChange?: (pageIndex: number, pageSize: number) => void;
  // Filtering
  columnFilters?: ColumnFiltersState;
  onColumnFiltersChange?: (filters: ColumnFiltersState) => void;
  globalFilter?: string;
  onGlobalFilterChange?: (value: string) => void;
  // Sorting
  sorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
  // Column visibility
  columnVisibility?: VisibilityState;
  onColumnVisibilityChange?: (visibility: VisibilityState) => void;
  // Row selection and actions
  onRowClick?: (row: TData) => void;
  getRowId?: (row: TData) => string;
  getRowClassName?: (row: TData, rowId: string) => string | undefined;
  /** Content for a full-width row under a row, such as its details once expanded; null shows none */
  renderExpandedRow?: (row: TData, rowId: string) => ReactNode | null;
  // Manual mode (server-side)
  manualPagination?: boolean;
  manualFiltering?: boolean;
  manualSorting?: boolean;
  // For cursor-based pagination (when total count is unknown)
  hasNextPage?: boolean;
  // Appearance
  emptyMessage?: string;
  title?: string;
  description?: string;
  // Toolbar options
  hideGlobalFilter?: boolean;
  hideColumnVisibility?: boolean;
  // Pagination position
  paginationPosition?: 'top' | 'bottom' | 'both';
  /**
   * Row spacing and type size. `comfortable` matches the `Table` recipe (40px rows, text-sm) for short
   * record lists; `compact` keeps wide, many-column tables on screen.
   * @default 'compact'
   */
  density?: 'compact' | 'comfortable';
  /** Fades the right edge and points at it while columns are scrolled out of view there */
  scrollCue?: boolean;
}
