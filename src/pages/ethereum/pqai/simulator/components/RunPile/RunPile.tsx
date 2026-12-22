import type { JSX } from 'react';
import clsx from 'clsx';

import { tally } from '@/pages/ethereum/pqai/simulator/utils/scenario';
import type { RunPileProps } from './RunPile.types';

/** Dots across a pile, and the grid step and dot size in the drawing's units */
const ACROSS = 8;
const STEP = 4;
const DOT = 3;
const PILE = ACROSS * STEP;
/** Columns past which only every other empty one is labelled */
const CROWDED = 9;

/**
 * One dot per run, piled over the number of holders that run needed. A pile is a button that picks out its runs in the
 * chart of the core. Today's count, and a pinned scenario's, are marked under the axis.
 */
export function RunPile({
  needed,
  runs,
  columns,
  today,
  pinned,
  power,
  selected,
  onSelect,
}: RunPileProps): JSX.Element {
  const counts = new Map(tally(needed).map(t => [t.holders, t.runs]));
  const rows = Math.ceil(runs / ACROSS);
  const height = rows * STEP;

  return (
    <div className="flex items-end">
      {columns.map((holders, column) => {
        const count = counts.get(holders) ?? 0;
        const isSelected = selected === holders;
        const label = holders === null ? 'None' : String(holders);
        return (
          <button
            key={label}
            type="button"
            disabled={count === 0}
            aria-pressed={isSelected}
            onClick={() => onSelect(isSelected ? undefined : holders)}
            className={clsx(
              'group flex min-w-0 flex-1 flex-col items-center rounded-xs pt-1 transition-colors focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-50',
              count > 0 && 'cursor-pointer hover:bg-muted-10',
              isSelected && 'bg-primary-10'
            )}
          >
            <span className="sr-only">{`${power}: ${label} in ${count} of ${runs} runs`}</span>
            <span aria-hidden className="text-2xs text-muted tabular-nums">
              {count > 0 ? count : ''}
            </span>
            <svg
              viewBox={`0 0 ${PILE} ${height}`}
              preserveAspectRatio="xMidYMax meet"
              className="h-25 w-full max-w-8 fill-primary"
              aria-hidden
            >
              {Array.from({ length: count }, (_, i) => (
                <circle
                  key={i}
                  cx={(i % ACROSS) * STEP + STEP / 2}
                  cy={height - Math.floor(i / ACROSS) * STEP - STEP / 2}
                  r={DOT / 2}
                />
              ))}
            </svg>
            <span aria-hidden className="w-full border-t border-border pt-1 text-xs text-muted tabular-nums">
              {columns.length <= CROWDED || column % 2 === 1 || count > 0 ? label : '\u00a0'}
            </span>
            <span aria-hidden className="flex min-h-4 flex-col items-center text-2xs whitespace-nowrap text-foreground">
              {today === holders && <span className="font-semibold">Today</span>}
              {pinned !== undefined && pinned === holders && <span className="text-muted">Pinned</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
