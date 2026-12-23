import type { JSX } from 'react';
import clsx from 'clsx';

import { tally } from '@/pages/ethereum/pqai/simulator/utils/scenario';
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
/** Columns labelled at most, counting from the tallest */
const CROWDED = 6;

/**
 * One dot per run, or per few when there are many, piled over the number of holders that run needed. Today's count, and a pinned scenario's, are marked under the axis.
 */
export function RunPile({ needed, runs, columns, today, pinned, power }: RunPileProps): JSX.Element {
  const counts = new Map(tally(needed).map(t => [t.holders, t.runs]));
  const most = Math.max(0, ...counts.values());
  const tallest = columns.findIndex(c => (counts.get(c) ?? 0) === most);
  const perDot = Math.max(1, Math.ceil(runs / MAX_DOTS));
  const rows = Math.ceil(runs / perDot / ACROSS);
  const height = rows * STEP;

  return (
    <div className="flex items-end">
      {columns.map((holders, column) => {
        const count = counts.get(holders) ?? 0;
        const label = holders === null ? 'None' : String(holders);
        return (
          <div key={label} className="flex min-w-0 flex-1 flex-col items-center pt-1 text-center">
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
              {Array.from({ length: Math.ceil(count / perDot) }, (_, i) => (
                <circle
                  key={i}
                  cx={(i % ACROSS) * STEP + STEP / 2}
                  cy={height - Math.floor(i / ACROSS) * STEP - STEP / 2}
                  r={DOT / 2}
                />
              ))}
            </svg>
            <span aria-hidden className="w-full border-t border-border pt-1 text-xs text-muted tabular-nums">
              {(column - tallest) % Math.ceil(columns.length / CROWDED) === 0 ? label : '\u00a0'}
            </span>
            <span aria-hidden className="flex flex-col items-center text-2xs whitespace-nowrap text-foreground">
              <span className="h-3.5 font-semibold">{today === holders && 'Core today'}</span>
              {pinned !== undefined && <span className="h-3.5 text-muted">{pinned === holders && 'Pinned'}</span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}
