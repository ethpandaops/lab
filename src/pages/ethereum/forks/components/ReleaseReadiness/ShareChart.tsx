import { memo, useEffect, useRef, useState, type JSX, type KeyboardEvent, type PointerEvent } from 'react';
import clsx from 'clsx';
import { useTween } from '@/pages/ethereum/forks/hooks/useTween';
import type { Forecast } from '@/pages/ethereum/forks/hooks/useReleaseReadiness';
import {
  totalCount,
  type ReleaseReadinessSummary,
  type StakeCounted,
  type TrendPoint,
} from '@/pages/ethereum/forks/utils/required-releases';
import { formatDay } from './format';

const EASE = 'cubic-bezier(0.2, 0, 0, 1)';
const TRAVEL_MS = 1300;
/** Points the measured line is drawn with while it moves between two views */
const MORPH_POINTS = 160;
const DAY = 86400;

type Point = [x: number, y: number];

const share = ({ counts }: TrendPoint): number => (counts.updated / totalCount(counts)) * 100;

/** A smooth line through every point that never overshoots them (monotone cubic) */
function curve(points: Point[]): string {
  const slopes = points.slice(1).map(([x, y], i) => (y - points[i]![1]) / (x - points[i]![0]));
  const tangents = points.map((_, i) => {
    const [before, after] = [slopes[i - 1], slopes[i]];
    if (before === undefined || after === undefined) return before ?? after ?? 0;
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  return points
    .slice(1)
    .map(([x, y], i) => {
      const [px, py] = points[i]!;
      const third = (x - px) / 3;
      return `C${px + third} ${py + tangents[i]! * third} ${x - third} ${y - tangents[i + 1]! * third} ${x} ${y}`;
    })
    .join('');
}

const line = (points: Point[]): string => `M${points[0]!.join(' ')}${curve(points)}`;
/** The area between two lines over the same times */
const area = (top: Point[], bottom: Point[]): string => {
  const back = [...bottom].reverse();
  return `${line(top)}L${back[0]!.join(' ')}${curve(back)}Z`;
};

/** The same number of points along any line, evenly spread over its time */
function resample(points: Point[]): number[] {
  const [first, last] = [points[0]![0], points.at(-1)![0]];
  let next = 1;
  return Array.from({ length: MORPH_POINTS }, (_, i) => {
    const x = first + ((last - first) * i) / (MORPH_POINTS - 1);
    while (next < points.length - 1 && points[next]![0] < x) next += 1;
    const [a, b] = [points[next - 1] ?? points[0]!, points[next] ?? points[0]!];
    const part = b[0] === a[0] ? 0 : Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])));
    return [x, a[1] + (b[1] - a[1]) * part];
  }).flat();
}

/** Each hour alone. Drawn apart from the chart, so they aren't drawn again for every step of a move */
const HourDots = memo(function HourDots({
  hours,
  start,
  end,
  top,
}: {
  hours: TrendPoint[];
  start: number;
  end: number;
  top: number;
}): JSX.Element {
  return (
    <svg className="absolute inset-0 size-full motion-safe:animate-highlight-new" aria-hidden>
      {hours.map(hour => (
        <circle
          key={hour.time}
          cx={`${((hour.time - start) / (end - start)) * 100}%`}
          cy={`${(1 - share(hour) / top) * 100}%`}
          r={1.75}
          className="fill-success-40 transition-all duration-500 motion-reduce:transition-none"
        />
      ))}
    </svg>
  );
});

/**
 * The updated share so far against half and, with a forecast, where it is likely to finish. Solid is measured; dashed
 * and hollow are projected. Any day can be read by pointing, touching or with the arrow keys.
 */
export function ShareChart({
  summary: { trend, hours },
  forecast,
  showForecast,
  stake,
  peak,
  activatesAt,
  isToday,
}: {
  summary: ReleaseReadinessSummary;
  /** Sets the scale even while it isn't shown, so the line keeps its place between the views */
  forecast?: Forecast;
  showForecast: boolean;
  /** Which stake the summary counts; the forecast is of all stake */
  stake: StakeCounted;
  /** The highest measured share (0-1) of known stake */
  peak: number;
  activatesAt: number;
  /** Whether the last measured point is now, rather than a day gone by */
  isToday: boolean;
}): JSX.Element {
  const plotRef = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<number>();
  const start = trend[0]!.time;
  const last = trend.at(-1)!;
  const days = (forecast?.points ?? []).map(({ time, middle, low, high }) => ({
    time,
    middle: middle * 100,
    low: low * 100,
    high: high * 100,
  }));
  const finish = days.at(-1);
  const told = 1 - (forecast?.unknownShare ?? 0);
  // Of the stake that can be told, the same updates are a larger share
  const times = stake === 'known' ? 1 / told : 1;
  const [lift = 1] = useTween([times]);
  // Room for known stake in either view, so the scale stays when the reader switches
  const highest = Math.max(peak * 100, finish ? finish.high / told : 0);
  const top = Math.min(100, Math.max(75, Math.ceil((highest + 2) / 25) * 25));
  const x = (time: number): number => ((time - start) / (activatesAt - start)) * 100;
  const y = (value: number): number => (1 - Math.min(value, 100) / top) * 100;
  const now = x(last.time);

  const measured = trend.map((point): Point => [x(point.time), y(share(point))]);
  const target = resample(measured);
  const moving = useTween(target);
  const settled = moving.every((value, i) => Math.abs(value - target[i]!) < 0.01);
  const drawn = settled
    ? measured
    : Array.from({ length: MORPH_POINTS }, (_, i): Point => [moving[i * 2]!, moving[i * 2 + 1]!]);
  const tip = drawn.at(-1)!;

  const path = (value: (day: (typeof days)[number]) => number): Point[] =>
    days.map(day => [x(day.time), y(value(day) * lift)]);
  useEffect(() => {
    const element = plotRef.current;
    if (!element || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const play = (name: string, frames: Keyframe[], delay: number, duration: number): Animation[] =>
      [...element.querySelectorAll(`[data-part="${name}"]`)].map(part =>
        part.animate(frames, { delay, duration, easing: EASE, fill: 'backwards' })
      );
    const running = [
      ...play(
        'future',
        [{ clipPath: `inset(-20px ${100 - now}% -20px 0)` }, { clipPath: 'inset(-20px 0 -20px 0)' }],
        250,
        TRAVEL_MS
      ),
      ...play('label', [{ opacity: 0 }, { opacity: 1 }], TRAVEL_MS + 150, 350),
      ...play(
        'landing',
        [{ opacity: 0, transform: 'scale(0.4)' }, { transform: 'scale(1.3)', offset: 0.6 }, { transform: 'none' }],
        TRAVEL_MS,
        450
      ),
    ];
    return () => running.forEach(animation => animation.cancel());
    // Plays once, when the chart first shows
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (picked === undefined) return;
    const close = (event: Event): void => {
      if (!plotRef.current?.contains(event.target as Node)) setPicked(undefined);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [picked]);

  /** The times the reader can stop at: each measured point, then each projected day */
  const stops = [
    ...trend.map(point => point.time),
    ...(showForecast
      ? days
          .map(day => day.time)
          .filter(time => time > last.time && (time === activatesAt || formatDay(time) !== formatDay(activatesAt)))
      : []),
  ];
  const pick = (event: PointerEvent<HTMLDivElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    const time = start + ((event.clientX - box.left) / box.width) * (activatesAt - start);
    setPicked(stops.reduce((best, at) => (Math.abs(at - time) < Math.abs(best - time) ? at : best)));
  };
  const stop = picked !== undefined && stops.includes(picked) ? picked : stops.at(-1)!;
  const onKeyDown = (event: KeyboardEvent): void => {
    // Each midnight, now, and the days to come
    const keyed = stops.filter(time => time % DAY === 0 || time >= last.time);
    const step = (sign: 1 | -1): number =>
      (sign === 1 ? keyed.find(time => time > stop) : keyed.findLast(time => time < stop)) ?? stop;
    const moves: Partial<Record<string, () => number | undefined>> = {
      ArrowRight: () => step(1),
      ArrowUp: () => step(1),
      ArrowLeft: () => step(-1),
      ArrowDown: () => step(-1),
      Home: () => stops[0],
      End: () => stops.at(-1),
    };
    const to = moves[event.key]?.();
    if (event.key === 'Escape') setPicked(undefined);
    if (to === undefined) return;
    event.preventDefault();
    setPicked(to);
  };

  const day = showForecast ? days.find(({ time }) => time === stop && time > last.time) : undefined;
  const point = trend.find(({ time }) => time === stop);
  const value = day ? day.middle * lift : point ? share(point) : 0;
  const range = day && [day.low * lift, day.high * lift].map(edge => Math.round(Math.min(100, edge)));
  // Read out where a move ends, not each step of it
  const said = day && [day.middle, day.low, day.high].map(edge => Math.round(Math.min(100, edge * times)));
  const valueText = said ? `${said[0]}%` : `${value.toFixed(1)}%`;
  const name =
    stop === last.time && isToday
      ? 'Now'
      : `${formatDay(stop)}${stop % DAY !== 0 && stop < last.time ? `, ${new Date(stop * 1000).toISOString().slice(11, 16)}` : ''}`;

  const end = finish && {
    middle: finish.middle * lift,
    low: finish.low * lift,
    high: Math.min(100, finish.high * lift),
  };

  const lineProps = { fill: 'none', vectorEffect: 'non-scaling-stroke' as const, strokeLinecap: 'round' as const };
  const plotProps = { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': true } as const;
  const future = clsx(
    'transition-opacity duration-300 motion-reduce:transition-none',
    !showForecast && 'pointer-events-none opacity-0'
  );

  return (
    <div className="min-w-0">
      <div className="flex h-5 items-center justify-between gap-3 text-xs/5">
        <h2 className="font-semibold text-foreground">{showForecast ? "Where it's heading" : 'Updated over time'}</h2>
        <p aria-hidden className="flex items-center gap-1.5 whitespace-nowrap text-foreground-70 tabular-nums">
          {picked !== undefined ? (
            <>
              {name}
              <span className="font-semibold text-foreground">{valueText}</span>
              {said && `(${said[1]}–${said[2]}%)`}
            </>
          ) : (
            showForecast && (
              <>
                <span className="h-2.5 w-4 rounded-2xs bg-success-20" />
                Likely range
              </>
            )
          )}
        </p>
      </div>
      <div className={clsx('mt-3 flex h-52 flex-col pl-9 text-xs/4 tabular-nums', finish ? 'pr-14' : 'pr-5')}>
        <div
          ref={plotRef}
          role="slider"
          tabIndex={0}
          aria-label="Day"
          aria-valuemin={0}
          aria-valuemax={stops.length - 1}
          aria-valuenow={stops.indexOf(stop)}
          aria-valuetext={`${name}: ${valueText}${said ? ` projected, likely ${said[1]}% to ${said[2]}%` : ' updated'}`}
          onKeyDown={onKeyDown}
          onPointerMove={pick}
          onPointerDown={pick}
          onPointerCancel={() => setPicked(undefined)}
          onPointerLeave={event => event.pointerType === 'mouse' && setPicked(undefined)}
          className="relative min-h-0 flex-1 cursor-crosshair touch-pan-y rounded-xs outline-offset-4 outline-foreground focus-visible:outline-2"
        >
          {[0, 25, 50, 75, 100]
            .filter(tick => tick <= top)
            .map(tick => (
              <div key={tick} className="absolute inset-x-0" style={{ top: `${y(tick)}%` }}>
                <div
                  className={
                    tick === 50 ? 'border-t-2 border-foreground' : clsx('border-t border-border', tick && 'opacity-60')
                  }
                />
                <span className="absolute right-full -translate-y-1/2 pr-2 text-muted">{tick}%</span>
              </div>
            ))}
          <span className="absolute left-0 pt-1.5 font-semibold text-foreground" style={{ top: `${y(50)}%` }}>
            {stake === 'known' ? 'Half of known' : 'Half'}
          </span>

          {finish && (
            <div data-part="future" className="absolute inset-0">
              <div className={clsx('absolute inset-0', future)}>
                <svg className="absolute size-full overflow-visible" {...plotProps}>
                  {[1, 0.75, 0.5, 0.25].map(part => (
                    <path
                      key={part}
                      d={area(
                        path(({ middle, high }) => middle + (high - middle) * part),
                        path(({ middle, low }) => middle + (low - middle) * part)
                      )}
                      className="fill-success"
                      opacity={0.11}
                    />
                  ))}
                  <path
                    d={line(path(({ middle }) => middle))}
                    {...lineProps}
                    className="stroke-success"
                    strokeWidth={2.25}
                    strokeDasharray="5 5"
                  />
                </svg>
              </div>
            </div>
          )}

          {hours && <HourDots hours={hours} start={start} end={activatesAt} top={top} />}
          <svg className="absolute inset-0 size-full overflow-visible" {...plotProps}>
            <path
              d={`M${drawn.map(pair => pair.join(' ')).join('L')}`}
              {...lineProps}
              className="stroke-success"
              strokeWidth={2.5}
              strokeLinejoin="round"
            />
          </svg>
          <span
            className="absolute -m-1.5 size-3 rounded-full bg-success ring-2 ring-surface"
            style={{ left: `${tip[0]}%`, top: `${tip[1]}%` }}
          />

          {picked !== undefined && (
            <div className="pointer-events-none absolute inset-y-0" style={{ left: `${x(stop)}%` }}>
              <div className="h-full border-l border-foreground-40" />
              {range && (
                <div
                  className="absolute -ml-0.75 w-1.5 rounded-full bg-success-40"
                  style={{ top: `${y(range[1]!)}%`, bottom: `${100 - y(range[0]!)}%` }}
                />
              )}
              <span
                className={clsx(
                  'absolute -m-1.75 size-3.5 rounded-full border-2 border-success',
                  day ? 'bg-surface' : 'bg-success'
                )}
                style={{ top: `${y(value)}%` }}
              />
            </div>
          )}

          {end && (
            <div aria-hidden className={clsx('absolute inset-y-0 left-full', future)}>
              {[
                { edge: end.high, top: `min(${y(end.high)}%, calc(${y(end.middle)}% - 1.25rem))` },
                { edge: end.low, top: `max(${y(end.low)}%, calc(${y(end.middle)}% + 1.25rem))` },
              ].map(({ edge, top: at }, i) => (
                <span
                  key={i === 0 ? 'high' : 'low'}
                  data-part="label"
                  className="absolute -translate-y-1/2 pl-3 text-foreground-70"
                  style={{ top: at }}
                >
                  {Math.round(edge)}%
                </span>
              ))}
              <div className="absolute" style={{ top: `${y(end.middle)}%` }}>
                <span
                  data-part="landing"
                  className="absolute -m-1.5 size-3 rounded-full border-2 border-success bg-surface"
                />
                <span data-part="label" className="absolute -translate-y-1/2 pl-3 text-xl/6 font-semibold text-success">
                  {Math.round(end.middle)}%
                </span>
              </div>
            </div>
          )}
        </div>
        <div aria-hidden className="relative mt-2 h-4 text-muted">
          {now > 22 && <span className={clsx(now < 38 && 'max-sm:hidden')}>{formatDay(start)}</span>}
          {now < 97 && (
            <span
              className={clsx(
                'absolute left-0 font-semibold text-foreground',
                now > 78 ? '-ml-6 -translate-x-full' : '-translate-x-1/2'
              )}
              style={{ left: `${now}%` }}
            >
              {isToday ? 'Today' : formatDay(last.time)}
            </span>
          )}
          <span className="absolute right-0 translate-x-1/2 font-semibold whitespace-nowrap text-foreground">
            {formatDay(activatesAt)}
          </span>
        </div>
      </div>
    </div>
  );
}
