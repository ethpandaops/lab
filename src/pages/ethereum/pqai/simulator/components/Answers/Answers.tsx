import type { JSX } from 'react';
import clsx from 'clsx';

import { THRESHOLDS } from '@/pages/ethereum/pqai/orbit/constants';
import { RunPile } from '@/pages/ethereum/pqai/simulator/components/RunPile';
import { countOf, passingText, tally } from '@/pages/ethereum/pqai/simulator/utils/scenario';

import type { AnswersProps } from './Answers.types';

/** Fewest columns a pile chart draws, so small counts keep their size */
const MIN_COLUMNS = 5;

const often = (runs: number, all: number): string =>
  runs === all
    ? `all ${all.toLocaleString('en-US')} runs`
    : `${runs.toLocaleString('en-US')} of ${all.toLocaleString('en-US')} runs`;

/**
 * For each threshold, how many holders it takes, how often, and against today. The one in focus is the one the rings
 * colour.
 */
export function Answers({ view, needed, today, pinned, certain, focus, onFocus }: AnswersProps): JSX.Element {
  return (
    <div className="grid h-full content-evenly gap-6 lg:gap-y-3 @2xl:grid-cols-3">
      {THRESHOLDS.map((t, i) => {
        const counts = needed.map(n => n[i] ?? null);
        const [top] = tally(counts);
        const [pinnedTop] = pinned ? tally(pinned.map(n => n[i] ?? null)) : [];
        const now = today[i] ?? null;
        const seen = [now, pinnedTop?.holders, ...new Set(counts)].flatMap(n => (n == null ? [] : [n]));
        const first = Math.max(1, Math.min(...seen) - 1);
        const length = Math.max(MIN_COLUMNS, Math.max(...seen) - first + 1);
        const columns: Array<number | null> = Array.from({ length }, (_, n) => first + n);
        if (counts.includes(null)) columns.push(null);
        const inFocus = i === focus;
        return (
          <section key={t.id} className="flex min-w-0 items-end gap-3">
            <button
              type="button"
              aria-pressed={inFocus}
              onClick={() => onFocus(i)}
              className={clsx(
                'group flex w-31 shrink-0 flex-col items-start self-stretch border-l-2 pl-3 text-left transition-colors focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-50',
                inFocus ? 'border-primary' : 'border-border hover:border-muted'
              )}
            >
              <span className={clsx('text-xs/5 font-medium', inFocus ? 'text-primary' : 'text-muted')}>
                {passingText(t, view).title}
              </span>
              <span
                className={clsx(
                  'font-semibold tracking-tight whitespace-nowrap text-foreground tabular-nums',
                  (top?.holders ?? 0) > 9 || view === 'organisation' ? 'text-lg/8' : 'text-2xl/8'
                )}
              >
                {top?.holders == null ? 'None' : countOf(top.holders, view)}
              </span>
              <span className="text-xs/5 text-muted tabular-nums">
                {certain ? 'in every run' : often(top?.runs ?? 0, counts.length)}
              </span>
              <span className="sr-only">
                Core today {now === null ? 'none' : countOf(now, view)}
                {pinned && `, pinned ${pinnedTop?.holders == null ? 'none' : countOf(pinnedTop.holders, view)}`}
              </span>
            </button>
            <div className="min-w-0 flex-1">
              <RunPile
                power={passingText(t, view).title}
                needed={counts}
                runs={counts.length}
                columns={columns}
                today={now}
                pinned={pinned ? (pinnedTop?.holders ?? null) : undefined}
              />
            </div>
          </section>
        );
      })}
    </div>
  );
}
