import type { JSX } from 'react';
import type { RunStripProps } from './RunStrip.types';

/**
 * Every run as a faint tick on one line, so a holder that merges in some runs and not in others shows two clumps
 * instead of one misleading range. The tall mark is the middle run, the ring is today.
 */
export function RunStrip({ values, median, today, pinned, max, color }: RunStripProps): JSX.Element {
  const x = (v: number): number => Math.min(100, (v / max) * 100);
  let path = '';
  for (const v of Array.from(values)) path += `M${x(v).toFixed(2)} 0V1`;
  return (
    <span aria-hidden className="relative block h-6 w-full">
      <span className="absolute inset-x-0 top-3 h-px bg-border" />
      <svg viewBox="0 0 100 1" preserveAspectRatio="none" className="absolute inset-x-0 top-1.5 h-3 w-full">
        <path
          d={path}
          style={{ stroke: color }}
          strokeWidth={1.5}
          strokeOpacity={0.3}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span
        className="absolute inset-y-0.5 w-1 -translate-x-1/2 rounded-full ring-1 ring-surface"
        style={{ left: `${x(median)}%`, backgroundColor: color }}
      />
      {today !== null && (
        <span
          className="absolute top-3 size-2.5 -translate-1/2 rounded-full border-2 border-foreground bg-surface"
          style={{ left: `${x(today)}%` }}
        />
      )}
      {pinned != null && (
        <span
          className="absolute top-3 size-2.5 -translate-1/2 rotate-45 border-2 border-muted bg-surface"
          style={{ left: `${x(pinned)}%` }}
        />
      )}
    </span>
  );
}
