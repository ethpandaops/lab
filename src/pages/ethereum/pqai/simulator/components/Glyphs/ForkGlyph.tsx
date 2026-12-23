import type { JSX } from 'react';

const COLUMNS = 3;

/** A calendar whose marked day hops when the date changes */
export function ForkGlyph({ day }: { day: string }): JSX.Element {
  const month = (Number(day.slice(5, 7)) - 1) % (COLUMNS * 2);
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="size-4 shrink-0">
      <rect
        x={1.75}
        y={2.75}
        width={12.5}
        height={11.5}
        rx={1.5}
        className="fill-none stroke-muted"
        strokeWidth={1.3}
      />
      <path d="M2 6h12M5 1.5v2.4M11 1.5v2.4" className="stroke-muted" strokeWidth={1.3} strokeLinecap="round" />
      <rect
        x={3.7}
        y={7.6}
        width={2.4}
        height={2.4}
        rx={0.5}
        className="fill-primary transition-transform duration-300 ease-out motion-reduce:transition-none"
        style={{ transform: `translate(${(month % COLUMNS) * 3.1}px, ${Math.floor(month / COLUMNS) * 3}px)` }}
      />
    </svg>
  );
}
