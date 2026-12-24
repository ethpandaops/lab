import type { JSX } from 'react';

import { RunStrip } from '@/pages/ethereum/pqai/simulator/components/RunStrip';
import type { RangeStatsProps } from './RangeStats.types';

/** Totals of the core, each with every run on a line, the range most runs fall in, and today's value */
export function RangeStats({ stats, certain }: RangeStatsProps): JSX.Element {
  return (
    <div className="grid grid-cols-1 overflow-hidden rounded-sm bg-surface outline -outline-offset-1 outline-border @md:grid-cols-2 @3xl:grid-cols-4">
      {stats.map(s => (
        <section key={s.name} className="flex min-w-0 flex-col gap-2 px-4 py-3.5 shadow-divider sm:px-5">
          <h3 className="text-xs/5 font-medium text-muted">{s.name}</h3>
          <p className="text-2xl/8 font-semibold tracking-tight text-foreground tabular-nums">
            {s.format(s.spread.median)}
          </p>
          <RunStrip
            values={s.values}
            median={s.spread.median}
            today={s.today}
            pinned={s.pinned}
            max={Math.max(s.today, s.pinned ?? 0, ...s.values) * 1.04}
            color="var(--color-primary)"
          />
          <dl className="grid grid-cols-auto-1fr gap-x-3 text-xs/5 tabular-nums">
            <dt className="text-muted">{certain ? 'Every run' : 'Middle 90% of runs'}</dt>
            <dd className="text-right text-foreground">
              {certain ? (
                'The same'
              ) : (
                <>
                  {s.format(s.spread.low).replace(s.unit ?? '', '')} to{' '}
                  {s.format(s.spread.high).replace(s.unit ?? '', '')}
                </>
              )}
            </dd>
            {s.pinned !== null && (
              <>
                <dt className="text-muted">Pinned</dt>
                <dd className="text-right text-foreground">{s.format(s.pinned)}</dd>
              </>
            )}
            <dt className="text-muted">{s.now}</dt>
            <dd className="text-right text-foreground">{s.format(s.today)}</dd>
          </dl>
        </section>
      ))}
    </div>
  );
}
