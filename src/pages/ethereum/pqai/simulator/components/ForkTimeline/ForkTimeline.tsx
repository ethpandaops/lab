import type { JSX } from 'react';
import clsx from 'clsx';

import { formatCompact, formatDayLabel } from '@/pages/ethereum/validators/utils/overview';

import type { ForkTimelineProps, Timeline } from './ForkTimeline.types';

/** Share of the width the days before the fork take. The runs after it fill the rest */
const BEFORE = 82;
const DOT_ROWS = 40;

const time = (day: string): number => Date.parse(`${day}T00:00:00Z`);

/** Values the axis marks, evenly spaced from zero to past `max` */
function ticksTo(max: number): number[] {
  const rough = max / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 2.5, 5, 10].find(m => m * power >= rough) ?? 10) * power;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

/**
 * Active validators from the snapshot to the fork, falling to where each run lands once stakers merge, with the forks
 * on the way marked.
 */
export function ForkTimeline({ timeline, pinned, forks }: ForkTimelineProps): JSX.Element {
  const first = timeline.days[0];
  const last = timeline.days.at(-1);
  if (!first || !last) return <></>;
  const [start, end] = [time(first.day), Math.max(time(last.day), time(first.day) + 1)];
  const ticks = ticksTo(Math.max(...timeline.days.map(d => d.validators), ...timeline.after));
  const max = ticks.at(-1) ?? 1;
  const x = (day: string): number => ((time(day) - start) / (end - start)) * BEFORE;
  const y = (validators: number): number => 100 - (validators / max) * 100;
  const path = (t: Timeline): string =>
    t.days.map((d, i) => `${i ? 'L' : 'M'}${x(d.day).toFixed(2)} ${y(d.validators).toFixed(2)}`).join('');
  const drop = (t: Timeline): string =>
    `M${BEFORE} ${y(t.days.at(-1)?.validators ?? 0).toFixed(2)}V${y(t.median).toFixed(2)}H100`;

  // Runs that land close together sit side by side, so the crowd shows where most of them end up
  const rows = new Map<number, number>();
  const dots = timeline.after.map(validators => {
    const row = Math.round((validators / max) * DOT_ROWS);
    const place = rows.get(row) ?? 0;
    rows.set(row, place + 1);
    return { row, place };
  });
  const widest = Math.max(1, ...rows.values());

  return (
    <figure className="flex flex-col gap-2">
      <div className="flex gap-3">
        <div aria-hidden className="relative h-50 w-10 shrink-0 text-right text-2xs text-muted tabular-nums">
          {ticks.map(t => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(t)}%` }}>
              {formatCompact(t, 0)}
            </span>
          ))}
        </div>
        <div className="relative h-50 min-w-0 flex-1">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="absolute inset-0 size-full">
            {ticks.map(t => (
              <path key={t} d={`M0 ${y(t)}H100`} className="stroke-border" vectorEffect="non-scaling-stroke" />
            ))}
            <path d={`${path(timeline)}V100H0Z`} className="fill-primary-10" />
            {pinned && (
              <path
                d={path(pinned) + drop(pinned)}
                className="fill-none stroke-muted"
                strokeDasharray="4 3"
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
              />
            )}
            <path
              d={path(timeline) + drop(timeline)}
              className="fill-none stroke-primary"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {forks.map(f => {
            const at = x(f.day);
            if (at < 0 || at > BEFORE + 0.01) return null;
            const late = at > BEFORE / 2;
            return (
              <div
                key={f.name}
                className="absolute inset-y-0 border-l border-dashed border-muted"
                style={{ left: `${at}%` }}
              >
                <span
                  className={clsx(
                    'absolute top-0 flex flex-col text-xs/4 whitespace-nowrap',
                    late ? 'right-2 items-end' : 'left-2 items-start'
                  )}
                >
                  <span className="font-semibold text-foreground">{f.name}</span>
                  <span className="text-muted">{formatDayLabel(f.day)}</span>
                  {f.expected && <span className="text-muted">expected</span>}
                </span>
              </div>
            );
          })}
          <div aria-hidden className="absolute inset-y-0 right-0" style={{ width: `${100 - BEFORE}%` }}>
            {dots.map((d, i) => (
              <span
                // Runs keep their place in the list
                // eslint-disable-next-line @eslint-react/no-array-index-key
                key={i}
                className="absolute size-1 -translate-y-1/2 rounded-full bg-primary-50"
                style={{ left: `${6 + (d.place / widest) * 88}%`, top: `${100 - (d.row / DOT_ROWS) * 100}%` }}
              />
            ))}
          </div>
        </div>
      </div>
      <figcaption className="flex justify-between gap-4 pl-13 text-xs text-muted tabular-nums">
        <span>
          {formatDayLabel(first.day)}
          <span className="block text-sm font-semibold text-foreground">{formatCompact(first.validators, 0)}</span>
        </span>
        <span className="text-right">
          After the fork
          <span className="block text-sm font-semibold text-foreground">{formatCompact(timeline.median, 0)}</span>
        </span>
      </figcaption>
    </figure>
  );
}
