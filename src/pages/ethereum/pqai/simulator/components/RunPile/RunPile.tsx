import type { JSX } from 'react';
import clsx from 'clsx';

import { columnLabel, inColumn, labelledColumns, NONE_GAP } from '@/pages/ethereum/pqai/simulator/utils/columns';
import type { RunPileProps } from './RunPile.types';

/** Dots across a pile, and the grid step and dot size in the drawing's units */
const ACROSS = 8;
const STEP = 4;
const DOT = 3;
const PILE = ACROSS * STEP;
/** Dots at most, so a pile keeps its size however many runs there are */
const MAX_DOTS = 200;
/** Columns up to which every pile has room for its count, unless three charts share a tablet's width. Past it only the tallest shows its own */
const ROOMY = 5;
/** Pixels a chart is at least wide, and when three share a tablet's width */
const WIDTH = 118;
const TABLET_WIDTH = 74;

/**
 * One dot per run, or per few when there are many, piled over the number of holders that run needed. Today's count, and a pinned scenario's, are marked under the axis.
 */
export function RunPile({ needed, runs, columns, today, pinned, power }: RunPileProps): JSX.Element {
  const counts = columns.map(column => needed.filter(n => inColumn(column, n)).length);
  const most = Math.max(...counts);
  const tallest = counts.indexOf(most);
  const labelled = labelledColumns(columns, tallest, WIDTH);
  const onTablet = labelledColumns(columns, tallest, TABLET_WIDTH);
  const perDot = Math.max(1, Math.ceil(runs / MAX_DOTS));
  const rows = Math.ceil(runs / perDot / ACROSS);
  const height = rows * STEP;

  return (
    <div className="flex items-end">
      {columns.map((column, i) => {
        const count = counts[i] ?? 0;
        const label = columnLabel(column);
        return (
          <div
            key={label}
            className="flex min-w-0 flex-1 flex-col items-center pt-1 text-center"
            style={column.from === Infinity ? { marginLeft: NONE_GAP } : undefined}
          >
            <span className="sr-only">{`${power}: ${label} in ${count} of ${runs} runs`}</span>
            <span
              aria-hidden
              className={clsx('text-2xs text-muted tabular-nums', count < most && '@2xl:@max-4xl:invisible')}
            >
              {count > 0 && (columns.length <= ROOMY || count === most) ? count : '\u00a0'}
            </span>
            <svg
              viewBox={`0 0 ${PILE} ${height}`}
              preserveAspectRatio="xMidYMax meet"
              className="h-17 w-full max-w-6 fill-primary lg:h-12 @7xl/page:h-17"
              aria-hidden
            >
              {Array.from({ length: Math.ceil(count / perDot) }, (_, dot) => (
                <circle
                  key={dot}
                  cx={(dot % ACROSS) * STEP + STEP / 2}
                  cy={height - Math.floor(dot / ACROSS) * STEP - STEP / 2}
                  r={DOT / 2}
                />
              ))}
            </svg>
            <span
              aria-hidden
              className="flex w-full justify-center border-t border-border pt-1 text-xs whitespace-nowrap text-muted tabular-nums"
            >
              <span className="@2xl:@max-4xl:hidden">{labelled.has(i) ? label : '\u00a0'}</span>
              <span className="hidden @2xl:@max-4xl:inline">{onTablet.has(i) ? label : '\u00a0'}</span>
            </span>
            <span aria-hidden className="flex flex-col items-center text-2xs whitespace-nowrap text-foreground">
              <span className="h-3.5 font-semibold">{inColumn(column, today) && 'Core today'}</span>
              {pinned !== undefined && <span className="h-3.5 text-muted">{inColumn(column, pinned) && 'Pinned'}</span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}
