import type { JSX } from 'react';
import clsx from 'clsx';

import { THRESHOLDS } from '@/pages/ethereum/pqai/orbit/constants';

import { holdersLabel, tally } from '@/pages/ethereum/pqai/simulator/utils/scenario';
import { RunPile } from '@/pages/ethereum/pqai/simulator/components/RunPile';
import type { OutcomesProps } from './Outcomes.types';

/** Fewest columns a pile chart draws, so small counts keep their size */
const MIN_COLUMNS = 6;

const often = (runs: number, all: number): string => (runs === all ? `all ${all} runs` : `${runs} of ${all} runs`);

/** For each threshold, how many holders it takes, how often, and against today */
export function Outcomes({ needed, today, pinned, pick, certain, onPick }: OutcomesProps): JSX.Element {
  return (
    <div className="grid grid-cols-1 overflow-hidden rounded-sm bg-surface outline -outline-offset-1 outline-border sm:grid-cols-3">
      {THRESHOLDS.map((t, i) => {
        const counts = needed.map(n => n[i] ?? null);
        const pinnedCounts = pinned?.map(n => n[i] ?? null);
        const [top] = tally(counts);
        const [pinnedTop] = pinnedCounts ? tally(pinnedCounts) : [];
        const now = today[i] ?? null;
        const seen = [now, pinnedTop?.holders, ...counts].flatMap(n => (n == null ? [] : [n]));
        const first = Math.max(1, Math.min(...seen) - 1);
        const length = Math.max(MIN_COLUMNS, Math.max(...seen) - first + 1);
        const columns: Array<number | null> = Array.from({ length }, (_, n) => first + n);
        if (counts.includes(null)) columns.push(null);
        return (
          <section key={t.id} className="flex min-w-0 flex-col gap-3 p-4 shadow-divider sm:px-5">
            <h3 className="text-sm font-semibold text-foreground">
              {t.power} ({t.label})
            </h3>
            <dl className={clsx('flex items-start', pinned ? 'gap-4' : 'gap-6')}>
              <div className="min-w-0 flex-1">
                <dt className="sr-only">In this scenario</dt>
                <dd className="flex flex-col">
                  <span
                    className={clsx(
                      'font-semibold tracking-tight whitespace-nowrap text-foreground tabular-nums',
                      pinned ? 'text-2xl/9' : 'text-3xl/9'
                    )}
                  >
                    {holdersLabel(top?.holders ?? null)}
                  </span>
                  <span className="text-xs/5 text-muted tabular-nums">
                    {certain ? 'every run is the same' : often(top?.runs ?? 0, counts.length)}
                  </span>
                </dd>
              </div>
              {pinned && (
                <div>
                  <dt className="text-xs/5 text-muted">Pinned</dt>
                  <dd className="text-lg/7 font-medium text-foreground tabular-nums">{pinnedTop?.holders ?? 'None'}</dd>
                </div>
              )}
              <div>
                <dt className="text-xs/5 text-muted">Today</dt>
                <dd className="text-lg/7 font-medium text-foreground tabular-nums">{now ?? 'None'}</dd>
              </div>
            </dl>
            <RunPile
              power={t.power}
              needed={counts}
              runs={counts.length}
              columns={columns}
              today={now}
              pinned={pinned ? (pinnedTop?.holders ?? null) : undefined}
              selected={pick?.threshold === i ? pick.holders : undefined}
              onSelect={holders => onPick(holders === undefined ? null : { threshold: i, holders })}
            />
          </section>
        );
      })}
    </div>
  );
}
