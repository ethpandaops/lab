import type { JSX, ReactNode } from 'react';
import clsx from 'clsx';
import { ShareValue } from '@/pages/ethereum/consensus/epoch-boundary/components/ShareValue';
import { MIN_SAMPLE, formatRate } from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

interface SlotZeroShareRow {
  id: string;
  name: ReactNode;
  /** What the name stands for, when it isn't one operator */
  note?: string;
  slot0: { num: number; den: number };
  rest: { num: number; den: number };
}

interface SlotZeroShareTableProps {
  nameHeader: string;
  rows: SlotZeroShareRow[];
  /** The outcome's colour, as in the charts */
  tone: 'accent' | 'warning';
}

/** Who one outcome happened to at slot 0, the most first, with bars of their counts and their own slots 2–31 */
export function SlotZeroShareTable({ nameHeader, rows, tone }: SlotZeroShareTableProps): JSX.Element {
  const max = Math.max(1, ...rows.map(r => r.slot0.num));
  return (
    <table className="w-full table-fixed text-left text-xs sm:text-sm">
      <thead>
        <tr className="text-xs text-muted *:pb-2 *:font-semibold">
          <th scope="col" className="w-1/2">
            {nameHeader}
          </th>
          <th scope="col">Slot 0</th>
          <th scope="col" className="text-right">
            Slots 2–31
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(r => (
          <tr key={r.id} className="border-t border-border align-top *:py-2.5">
            <th scope="row" className="pr-4 font-normal wrap-anywhere text-foreground">
              {r.name}
              {r.note && <span className="block text-xs text-muted">{r.note}</span>}
              <span
                aria-hidden
                className={clsx('mt-1 block h-1.5 rounded-full', tone === 'accent' ? 'bg-accent' : 'bg-warning')}
                style={{ width: `${(r.slot0.num / max) * 100}%` }}
              />
            </th>
            <td>
              <ShareValue {...r.slot0} />
            </td>
            <td className="text-right tabular-nums">
              {r.rest.den < MIN_SAMPLE ? 'too few' : formatRate(r.rest.num, r.rest.den)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
