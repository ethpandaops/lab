import { useState, type JSX, type KeyboardEvent, type PointerEvent } from 'react';

import { axisTicks, DAY, type AxisTick } from '@/pages/ethereum/validators/utils/time-axis';

import type { TimeGraphProps } from './TimeGraph.types';

/** Narrower graphs are laid out for a phone */
const PHONE_WIDTH = 640;
const AXIS_HEIGHT = 22;
/** The tooltip's width, as `w-60` gives it */
const TIP_WIDTH = 240;

/** A graph over time: its time labels, and a readout of the time the reader points to, taps or picks with arrow keys */
export function TimeGraph({
  label,
  width,
  inset,
  height,
  from,
  to,
  isDay,
  end,
  endLabel,
  lastReadable,
  step,
  markAt = time => time,
  describe,
  tooltip,
  children,
}: TimeGraphProps): JSX.Element {
  const [picked, setPicked] = useState<number>();
  const isPhone = width < PHONE_WIDTH;
  const right = width - inset;
  const x = (time: number): number => inset + ((time - from) / (to - from)) * (right - inset);
  const bottom = height - AXIS_HEIGHT;
  const clamp = (time: number): number => Math.min(lastReadable, Math.max(from, time));
  const at = picked === undefined ? undefined : clamp(picked);

  const onPointer = (event: PointerEvent<HTMLDivElement>): void => {
    const left = event.clientX - event.currentTarget.getBoundingClientRect().left;
    setPicked(from + ((left - inset) / (right - inset)) * (to - from));
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    const current = at ?? clamp(end);
    const moves: Partial<Record<string, number>> = {
      ArrowRight: current + step,
      ArrowUp: current + step,
      ArrowLeft: current - step,
      ArrowDown: current - step,
      Home: from,
      End: end,
    };
    const next = moves[event.key];
    if (event.key === 'Escape') setPicked(undefined);
    if (next === undefined) return;
    event.preventDefault();
    setPicked(clamp(next));
  };

  const endX = x(isDay ? end : Math.min(to - DAY / 2, end));
  const ticks: AxisTick[] = [];
  for (const tick of axisTicks(from, to, isDay, isPhone)) {
    const left = x(tick.time);
    const previous = ticks.at(-1);
    if (left < inset + 14 || left > right - 14 || Math.abs(left - Math.min(endX, right)) < 52) continue;
    if (!previous || left - x(previous.time) >= 46) ticks.push(tick);
  }
  const markX = at === undefined ? 0 : Math.min(right, Math.max(inset, x(markAt(at))));

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={Math.round(from)}
      aria-valuemax={Math.round(lastReadable)}
      aria-valuenow={Math.round(at ?? clamp(end))}
      aria-valuetext={describe(at ?? clamp(end))}
      onKeyDown={onKeyDown}
      onPointerMove={onPointer}
      onPointerDown={onPointer}
      onPointerLeave={event => event.pointerType === 'mouse' && setPicked(undefined)}
      onBlur={() => setPicked(undefined)}
      className="relative touch-pan-y focus:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-inset"
    >
      <svg aria-hidden width={width} height={height} className="block text-xs tabular-nums">
        {children({ x, bottom, isPhone })}
        <g textAnchor="middle" className="fill-muted">
          {ticks.map(tick => (
            <text key={tick.time} x={x(tick.time)} y={height - 6}>
              {tick.label}
            </text>
          ))}
          <text
            x={Math.min(endX, right)}
            y={height - 6}
            textAnchor={endX > right - 18 ? 'end' : 'middle'}
            className="fill-foreground font-semibold"
          >
            {endLabel}
          </text>
        </g>
        {at !== undefined && <line x1={markX} x2={markX} y1={4} y2={bottom} className="stroke-foreground-60" />}
      </svg>
      {at !== undefined && (
        <div
          aria-hidden
          className="pointer-events-none absolute top-6 z-10 w-60 rounded-xs bg-surface px-2.5 py-1.5 text-xs/5 text-foreground-70 tabular-nums shadow-lg outline outline-foreground-25"
          style={{
            left: Math.max(4, Math.min(width - TIP_WIDTH - 4, markX > width / 2 ? markX - TIP_WIDTH - 10 : markX + 10)),
          }}
        >
          {tooltip(at)}
        </div>
      )}
    </div>
  );
}
