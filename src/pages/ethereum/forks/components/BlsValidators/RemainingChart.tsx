import { useState, type JSX, type PointerEvent, type ReactNode } from 'react';
import { formatDay } from '@/pages/ethereum/forks/utils/format-day';
import { FORK_NAMES, formatForkDay, type PlannedFork } from '@/pages/ethereum/forks/utils/planned-forks';
import { useWidth } from './useWidth';

const DAY = 86_400;
const HEIGHT = 236;
const TOP = 34;
const BOTTOM = 26;
const LEFT = 36;

/** Validators at a time, in Unix seconds */
export interface RemainingPoint {
  time: number;
  value: number;
}

export interface RemainingProjection {
  /** At Izar at today's pace, and at the fastest and the slowest pace */
  at: number;
  value: number;
  low: number;
  high: number;
  /** Conversions a day, from now on, that would leave none by then */
  needed: number;
  /** What is left now at today's pace, where the line that leaves none starts */
  now: RemainingPoint;
}

/** Round steps that hold `max`, with at most five of them */
function ticksOf(max: number): number[] {
  const power = 10 ** Math.floor(Math.log10(Math.max(1, max)));
  const step = [0.25, 0.5, 1, 2.5].map(part => part * power).find(size => max / size <= 4) ?? 5 * power;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

const short = (value: number): string => (value >= 1000 ? `${Number((value / 1000).toFixed(1))}k` : String(value));

/**
 * The count so far and, with a date for Izar, where today's pace leads by then, beside the line that would leave none.
 * Solid is measured and dashed projected. Any day can be read by pointing or touching.
 */
export function RemainingChart({
  measured,
  projection,
  heze,
  izar,
  unitsEach,
  format,
  lastName,
  note,
}: {
  /** Oldest first, one a day */
  measured: readonly RemainingPoint[];
  projection: RemainingProjection | undefined;
  heze: PlannedFork;
  izar: PlannedFork;
  /** What one validator is on the scale: 1, or its ETH */
  unitsEach: number;
  /** Words for a number of validators. Projected ones are rounded */
  format: (value: number, isProjected: boolean) => string;
  /** What the axis calls the last day measured */
  lastName: string;
  note: ReactNode;
}): JSX.Element {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [picked, setPicked] = useState<number>();
  const first = measured[0]!;
  const last = measured.at(-1)!;
  const end = Math.max(projection?.at ?? last.time, last.time);
  const right = projection ? 62 : 52;
  const ticks = ticksOf(Math.max(...measured.map(point => point.value)) * unitsEach).map(units => ({
    units,
    value: units / unitsEach,
  }));
  const top = ticks.at(-1)!.value;
  const x = (time: number): number => LEFT + ((time - first.time) / (end - first.time)) * (width - LEFT - right);
  const y = (value: number): number => TOP + (1 - value / top) * (HEIGHT - TOP - BOTTOM);
  const at = (time: number, value: number): string => `${x(time).toFixed(1)} ${y(value).toFixed(1)}`;

  const ahead: RemainingPoint[] = [];
  if (projection) {
    const perSecond = (projection.value - last.value) / (projection.at - last.time);
    for (let time = (Math.floor(last.time / DAY) + 1.5) * DAY; time < projection.at; time += DAY) {
      ahead.push({ time, value: last.value + perSecond * (time - last.time) });
    }
    ahead.push({ time: projection.at, value: projection.value });
  }
  const stops = [...measured, ...ahead];
  const stop = picked === undefined ? undefined : stops[picked];
  const isAhead = picked !== undefined && picked >= measured.length;
  const pick = (event: PointerEvent<HTMLDivElement>): void => {
    const from = event.clientX - event.currentTarget.getBoundingClientRect().left;
    setPicked(
      stops.reduce(
        (best, { time }, i) => (Math.abs(x(time) - from) < Math.abs(x(stops[best]!.time) - from) ? i : best),
        0
      )
    );
  };

  const hezeX = heze.at !== undefined && heze.at >= first.time && heze.at <= end ? x(heze.at) : undefined;
  const isTight = hezeX !== undefined && x(end) - hezeX < 62;
  const room = x(end) - x(last.time);
  const neededX = x(last.time) + room * 0.45 - 6;
  const label = `${formatDay(first.time)} ${format(first.value, false)}, ${formatDay(last.time)} ${format(last.value, false)}${
    projection ? `, ${formatForkDay(izar)} ${format(projection.value, true)} at today's pace` : ''
  }`;
  return (
    <div className="min-w-0">
      <div className="flex min-h-5 flex-wrap items-center justify-between gap-x-3 text-xs/5">
        <div className="flex items-center gap-1.5">
          <h2 className="text-sm/5 font-semibold text-foreground">{projection ? "Where it's heading" : 'Over time'}</h2>
          {note}
        </div>
        <p aria-hidden className="text-foreground-70 tabular-nums">
          {stop ? (
            <>
              {formatDay(stop.time)}{' '}
              <span className="font-semibold text-foreground">{format(stop.value, isAhead)}</span>
            </>
          ) : (
            projection && "Dashes: at today's pace"
          )}
        </p>
      </div>
      <div
        ref={ref}
        role="img"
        aria-label={label}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerCancel={() => setPicked(undefined)}
        onPointerLeave={event => event.pointerType === 'mouse' && setPicked(undefined)}
        className="mt-2 cursor-crosshair touch-pan-y"
        style={{ height: HEIGHT }}
      >
        {width > 0 && (
          <svg width={width} height={HEIGHT} aria-hidden className="overflow-visible text-xs tabular-nums">
            {ticks.map(({ units, value }) => (
              <g key={units}>
                <line x1={LEFT} x2={width - right} y1={y(value)} y2={y(value)} className="stroke-border" />
                <text x={LEFT - 6} y={y(value) + 4} textAnchor="end" className="fill-foreground-70">
                  {short(units)}
                </text>
              </g>
            ))}
            {hezeX !== undefined && (
              <>
                <line
                  x1={hezeX}
                  x2={hezeX}
                  y1={TOP - 6}
                  y2={y(0)}
                  strokeDasharray={heze.standing === 'target' ? '3 3' : undefined}
                  className="stroke-foreground"
                />
                <text
                  x={isTight ? hezeX - 5 : hezeX}
                  y={TOP - 12}
                  textAnchor={isTight ? 'end' : 'middle'}
                  className="fill-foreground font-semibold"
                >
                  {FORK_NAMES.heze} {formatForkDay(heze)}
                </text>
              </>
            )}
            {projection && (
              <>
                <rect
                  x={x(end) - 3}
                  y={y(projection.value)}
                  width={6}
                  height={y(0) - y(projection.value)}
                  rx={2}
                  className="fill-danger"
                />
                <line
                  x1={x(end)}
                  x2={x(end)}
                  y1={TOP - 6}
                  y2={y(projection.value)}
                  strokeDasharray={izar.standing === 'target' ? '3 3' : undefined}
                  className="stroke-danger"
                />
                <text
                  x={isTight ? x(end) + 3 : x(end)}
                  y={TOP - 12}
                  textAnchor={isTight ? 'start' : 'middle'}
                  className="fill-danger font-semibold"
                >
                  {FORK_NAMES.izar}
                </text>
                <path
                  d={`M${at(last.time, last.value)}L${at(end, projection.high)}L${at(end, projection.low)}Z`}
                  className="fill-danger-20"
                />
                <line
                  x1={x(projection.now.time)}
                  y1={y(projection.now.value)}
                  x2={x(end)}
                  y2={y(0)}
                  strokeWidth={1.75}
                  strokeDasharray="2 4"
                  strokeLinecap="round"
                  className="stroke-success"
                />
                {room >= 40 && (
                  <text
                    x={neededX}
                    y={y(top * 0.36)}
                    textAnchor="end"
                    strokeWidth={4}
                    paintOrder="stroke"
                    className="fill-success stroke-surface font-semibold"
                  >
                    {Math.ceil(projection.needed).toLocaleString('en-US')} a day
                    <tspan x={neededX} dy={15} className="fill-foreground-70 font-normal">
                      clears it in time
                    </tspan>
                  </text>
                )}
                <line
                  x1={x(last.time)}
                  y1={y(last.value)}
                  x2={x(end)}
                  y2={y(projection.value)}
                  strokeWidth={2.25}
                  strokeDasharray="5 4"
                  className="stroke-danger"
                />
              </>
            )}
            <path
              d={`M${measured.map(({ time, value }) => at(time, value)).join('L')}`}
              fill="none"
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              className="stroke-foreground"
            />
            {stop && (
              <>
                <line x1={x(stop.time)} x2={x(stop.time)} y1={TOP} y2={y(0)} className="stroke-foreground-40" />
                <circle
                  cx={x(stop.time)}
                  cy={y(stop.value)}
                  r={5}
                  strokeWidth={2}
                  className={isAhead ? 'fill-surface stroke-danger' : 'fill-foreground stroke-surface'}
                />
              </>
            )}
            <circle
              cx={x(last.time)}
              cy={y(last.value)}
              r={5}
              strokeWidth={2}
              className="fill-foreground stroke-surface"
            />
            {projection ? (
              <>
                <circle
                  cx={x(end)}
                  cy={y(projection.value)}
                  r={5}
                  strokeWidth={2.5}
                  className="fill-surface stroke-danger"
                />
                <text x={x(end) + 11} y={y(projection.value) + 5} className="fill-danger text-sm font-semibold">
                  {format(projection.value, true)}
                </text>
              </>
            ) : (
              <text x={x(last.time) + 10} y={y(last.value) + 5} className="fill-foreground text-sm font-semibold">
                {format(last.value, false)}
              </text>
            )}
            <text x={LEFT} y={HEIGHT - 6} className="fill-foreground-70">
              {formatDay(first.time)}
            </text>
            {(!projection || room >= 48) && (
              <text x={x(last.time)} y={HEIGHT - 6} textAnchor="middle" className="fill-foreground font-semibold">
                {lastName}
              </text>
            )}
            {projection && (
              <text x={x(end)} y={HEIGHT - 6} textAnchor="middle" className="fill-foreground font-semibold">
                {formatForkDay(izar)}
              </text>
            )}
          </svg>
        )}
      </div>
    </div>
  );
}
