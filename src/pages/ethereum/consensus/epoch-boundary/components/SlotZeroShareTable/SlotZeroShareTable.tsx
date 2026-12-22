import type { JSX, ReactNode } from 'react';
import clsx from 'clsx';
import { Table } from '@/components/Lists/Table';
import { MIN_SAMPLE, formatRate } from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

interface SlotZeroShareRow {
  id: string;
  name: ReactNode;
  slot0: { num: number; den: number };
  rest: { num: number; den: number };
}

interface SlotZeroShareTableProps {
  nameHeader: string;
  rows: SlotZeroShareRow[];
  outcome: 'orphaned' | 'empty';
}

/** Each outcome's column header and its colour, as in the charts */
const OUTCOMES = {
  orphaned: { header: 'Orphaned', barClassName: 'bg-warning' },
  empty: { header: 'Empty', barClassName: 'bg-data-blue' },
};

const rate = ({ num, den }: SlotZeroShareRow['slot0']): string =>
  den < MIN_SAMPLE ? 'too few' : (formatRate(num, den) ?? 'n/a');

/** Who one outcome happened to at slot 0, the most first: a bar and count, then its share there and at slots 2–31 */
export function SlotZeroShareTable({ nameHeader, rows, outcome }: SlotZeroShareTableProps): JSX.Element {
  const { header, barClassName } = OUTCOMES[outcome];
  const max = Math.max(1, ...rows.map(r => r.slot0.num));
  return (
    <Table<SlotZeroShareRow>
      variant="nested"
      data={rows}
      getRowKey={row => row.id}
      columns={[
        {
          header: nameHeader,
          accessor: row => <span className="block min-w-20 wrap-break-word whitespace-normal">{row.name}</span>,
        },
        {
          header: <span className="sr-only">Count against the highest</span>,
          accessor: ({ slot0 }) => (
            <span aria-hidden className="block min-w-16">
              <span
                className={clsx('block h-1.5 rounded-full', barClassName)}
                style={{ width: `${(slot0.num / max) * 100}%` }}
              />
            </span>
          ),
          cellClassName: 'hidden sm:table-cell sm:w-1/4',
          headerClassName: 'hidden sm:table-cell',
        },
        {
          header,
          accessor: ({ slot0 }) => (
            <span className="text-xs sm:text-sm">
              <span className="font-semibold text-foreground">{slot0.num.toLocaleString()}</span> of{' '}
              {slot0.den.toLocaleString()}
            </span>
          ),
          cellClassName: 'text-right text-muted',
          headerClassName: 'text-right',
        },
        {
          header: 'Slot 0',
          accessor: ({ slot0 }) => (
            <span className={slot0.den < MIN_SAMPLE ? 'text-muted' : 'text-foreground'}>{rate(slot0)}</span>
          ),
          cellClassName: 'text-right',
          headerClassName: 'text-right',
        },
        {
          header: 'Slots 2–31',
          accessor: ({ rest }) => rate(rest),
          cellClassName: 'text-right text-muted',
          headerClassName: 'text-right',
        },
      ]}
    />
  );
}
