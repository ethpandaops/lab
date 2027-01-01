import { useState, type JSX, type PointerEvent, type ReactNode } from 'react';
import clsx from 'clsx';
import { useWidth } from './useWidth';

const TOP = 18;
const BOTTOM = 20;
const LEFT = 30;
/** Keeps the last bar and its label inside the plot */
const RIGHT = 2;

export interface Bar {
  /** What the bar is of, such as a day */
  name: string;
  value: number;
  /** Under the bar, on the axis */
  tick?: string;
}

/** Ticks at 0, half and the top of a round scale that holds `max` */
function scaleOf(max: number): number[] {
  const power = 10 ** Math.floor(Math.log10(Math.max(1, max)));
  const top = [1, 2, 4, 6, 10].map(step => step * power).find(step => step >= max) ?? max;
  return top < 2 ? [0, top] : [0, top / 2, top];
}

/** Counts over time as bars, with the largest and the last labelled. Any bar can be read by pointing or touching */
export function BarPlot({
  label,
  bars,
  fillClassName,
  summary,
}: {
  label: string;
  bars: readonly Bar[];
  fillClassName: string;
  /** Over the plot while no bar is read */
  summary: ReactNode;
}): JSX.Element {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [picked, setPicked] = useState<number>();
  const height = 158;
  const max = Math.max(...bars.map(bar => bar.value), 0);
  const ticks = scaleOf(max);
  const top = ticks.at(-1)!;
  const step = (width - LEFT - RIGHT) / bars.length;
  const thick = Math.max(1.5, step - (step > 9 ? 3 : 1));
  const y = (value: number): number => TOP + (1 - value / top) * (height - TOP - BOTTOM);
  const centre = (i: number): number => LEFT + (i + 0.5) * step;
  const largest = bars.findIndex(bar => bar.value === max);
  const last = bars.length - 1;
  const named = [largest, ...(Math.abs(centre(last) - centre(largest)) > 30 ? [last] : [])];
  const pick = (event: PointerEvent<HTMLDivElement>): void => {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left;
    setPicked(Math.max(0, Math.min(last, Math.floor((x - LEFT) / step))));
  };
  const bar = picked === undefined ? undefined : bars[picked];
  return (
    <>
      <p className="h-5 text-xs/5 text-foreground-70 tabular-nums">
        {bar ? (
          <>
            {bar.name} <span className="font-semibold text-foreground">{bar.value.toLocaleString('en-US')}</span>
          </>
        ) : (
          summary
        )}
      </p>
      <div
        ref={ref}
        role="img"
        aria-label={`${label}: ${bars.map(({ name, value }) => `${name} ${value}`).join(', ')}`}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerCancel={() => setPicked(undefined)}
        onPointerLeave={event => event.pointerType === 'mouse' && setPicked(undefined)}
        className="mt-2 cursor-crosshair touch-pan-y"
        style={{ height }}
      >
        {width > 0 && (
          <svg width={width} height={height} aria-hidden className="overflow-visible text-xs tabular-nums">
            {ticks.map(tick => (
              <g key={tick}>
                <line x1={LEFT} x2={width} y1={y(tick)} y2={y(tick)} className="stroke-border" />
                <text x={LEFT - 6} y={y(tick) + 4} textAnchor="end" className="fill-foreground-70">
                  {tick}
                </text>
              </g>
            ))}
            {picked !== undefined && (
              <rect
                x={LEFT + picked * step}
                y={TOP}
                width={step}
                height={height - TOP - BOTTOM}
                className="fill-foreground-7"
              />
            )}
            {/* On a base in the card's colour, so the grid doesn't show through a tint */}
            {['fill-surface', fillClassName].map(className => (
              <g key={className} className={className}>
                {bars.map(
                  ({ name, value }, i) =>
                    value > 0 && (
                      <rect
                        key={name}
                        x={centre(i) - thick / 2}
                        y={Math.min(y(value), y(0) - 2)}
                        width={thick}
                        height={Math.max(2, y(0) - y(value))}
                        rx={Math.min(2, thick / 3)}
                      />
                    )
                )}
              </g>
            ))}
            {max > 0 &&
              named.map(i => (
                <text
                  key={bars[i]!.name}
                  x={Math.min(width - 8, centre(i))}
                  y={y(bars[i]!.value) - 5}
                  textAnchor="middle"
                  className={clsx('fill-foreground font-semibold', bars[i]!.value === 0 && 'hidden')}
                >
                  {bars[i]!.value.toLocaleString('en-US')}
                </text>
              ))}
            {bars.map(
              ({ name, tick }, i) =>
                tick && (
                  <text key={name} x={centre(i)} y={height - 4} textAnchor="middle" className="fill-foreground-70">
                    {tick}
                  </text>
                )
            )}
          </svg>
        )}
      </div>
    </>
  );
}
