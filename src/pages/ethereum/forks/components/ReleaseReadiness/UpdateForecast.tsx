import { useEffect, useRef, useState, type JSX, type PointerEvent, type RefObject } from 'react';
import { clsx } from 'clsx';
import {
  BLOCK_WINDOW_HOURS,
  totalCount,
  type ReleaseReadinessSummary,
  type TrendPoint,
} from '@/pages/ethereum/forks/utils/required-releases';
import type { ForecastPoint } from '@/pages/ethereum/forks/utils/release-projection';
import { formatDay } from './format';

const EASE = 'cubic-bezier(0.2, 0, 0, 1)';
const TRAVEL_MS = 1400;
/** The chart's top: a little over half, so half is its ceiling until the share gets there */
const LOW_TOP = 52;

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

/**
 * The updated share so far, and where it is likely to finish against half. Solid is measured; dashed and hollow are
 * projected. The future opens from today once, and holding or hovering a day gives its value and range.
 */
export function UpdateForecast({
  summary: { trend, hours = [] },
  forecast,
  first,
  activatesAt,
  playedRef,
}: {
  summary: ReleaseReadinessSummary;
  forecast: ForecastPoint[];
  /** Where the first projection finished, in percent */
  first?: number;
  activatesAt: number;
  /** Whether the opening has played, kept by the page so another view and back doesn't play it again */
  playedRef: RefObject<boolean>;
}): JSX.Element {
  const plotRef = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<number>();
  const start = trend[0]!.time;
  const today = trend.at(-1)!;
  const days = forecast.map(({ time, middle, low, high }) => ({
    time,
    middle: middle * 100,
    low: low * 100,
    high: high * 100,
  }));
  const finish = days.at(-1)!;
  const peak = Math.max(share(today), finish.high);
  const top = peak > 50 ? Math.min(100, Math.ceil((peak + 2) / 25) * 25) : LOW_TOP;
  const x = (time: number): number => ((time - start) / (activatesAt - start)) * 100;
  const y = (value: number): number => (1 - value / top) * 100;
  /** The edge of the range, or of a part (0-1) of it around the middle */
  const edge = (side: 'low' | 'high', part: number): Point[] =>
    days.map(day => [x(day.time), y(day.middle + (day[side] - day.middle) * part)]);
  const middle = days.map((day): Point => [x(day.time), y(day.middle)]);
  const now = x(today.time);

  useEffect(() => {
    const element = plotRef.current;
    if (!element || playedRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const parts = (name: string): Element[] => [...element.querySelectorAll(`[data-part="${name}"]`)];
    const options = { easing: EASE, fill: 'backwards' as const };
    const running = [
      ...parts('future').map(el =>
        el.animate([{ clipPath: `inset(-20px ${100 - now}% -20px 0)` }, { clipPath: 'inset(-20px 0 -20px 0)' }], {
          ...options,
          delay: 250,
          duration: TRAVEL_MS,
        })
      ),
      ...parts('landing').map((el, i) =>
        el.animate(
          [
            { opacity: 0, transform: 'scale(0.4)' },
            { opacity: 1, transform: 'scale(1)' },
          ],
          { ...options, delay: TRAVEL_MS + i * 60, duration: 350 }
        )
      ),
      ...parts('label').map(el =>
        el.animate([{ opacity: 0 }, { opacity: 1 }], { ...options, delay: TRAVEL_MS + 100, duration: 350 })
      ),
    ];
    const opened = setTimeout(() => (playedRef.current = true), TRAVEL_MS);
    return () => {
      clearTimeout(opened);
      running.forEach(animation => animation.cancel());
    };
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

  const pick = (event: PointerEvent<HTMLDivElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    const time = start + ((event.clientX - box.left) / box.width) * (activatesAt - start);
    const options = [...trend.map(point => point.time), ...days.map(day => day.time).filter(at => at > today.time)];
    setPicked(options.reduce((best, at) => (Math.abs(at - time) < Math.abs(best - time) ? at : best)));
  };
  const pickedDay = days.find(day => day.time === picked && day.time > today.time);
  const pickedHour = trend.find(point => point.time === picked);
  const pickedValue = pickedDay?.middle ?? (pickedHour && share(pickedHour));

  const lineProps = { fill: 'none', vectorEffect: 'non-scaling-stroke' as const, strokeLinecap: 'round' as const };

  return (
    <div className="flex h-48 w-full flex-col pr-15 pl-9 text-xs/4 tabular-nums lg:h-53">
      <div
        ref={plotRef}
        aria-hidden
        className="relative min-h-0 flex-1 cursor-crosshair touch-pan-y"
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerCancel={() => setPicked(undefined)}
        onPointerLeave={event => event.pointerType === 'mouse' && setPicked(undefined)}
      >
        {[0, 25, 50, 75, 100]
          .filter(value => value <= top)
          .map(value => (
            <div key={value} className="absolute inset-x-0" style={{ top: `${y(value)}%` }}>
              <div
                className={
                  value === 50 ? 'border-t-2 border-foreground' : clsx('border-t border-border', value && 'opacity-60')
                }
              />
              <span className="absolute right-full -translate-y-1/2 pr-2 text-muted">{value}%</span>
            </div>
          ))}
        <span className="absolute left-0 pt-1.5 text-foreground" style={{ top: `${y(50)}%` }}>
          <span className="font-semibold">Half</span>
        </span>

        <div
          className="absolute bottom-0 border-l border-foreground-25"
          style={{ left: `${now}%`, top: `calc(${y(50)}% + 1.75rem)` }}
        />
        <div className="absolute right-0 bottom-0 border-l border-foreground-25" style={{ top: `${y(50)}%` }} />

        <div data-part="future" className="absolute inset-0">
          <svg className="size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            {[1, 0.75, 0.5, 0.25].map(part => (
              <path
                key={part}
                d={area(edge('high', part), edge('low', part))}
                className="fill-success"
                opacity={0.11}
              />
            ))}
            <path d={line(middle)} {...lineProps} className="stroke-success" strokeWidth={2.25} strokeDasharray="5 5" />
          </svg>
        </div>

        <svg className="absolute inset-0 size-full overflow-visible" aria-hidden>
          {hours.map(point => (
            <circle
              key={point.time}
              cx={`${x(point.time)}%`}
              cy={`${y(share(point))}%`}
              r={1.75}
              className="fill-success-40"
            />
          ))}
        </svg>
        <svg
          className="absolute inset-0 size-full overflow-visible"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden
        >
          <path
            d={`M${trend.map(point => `${x(point.time)} ${y(share(point))}`).join('L')}`}
            {...lineProps}
            className="stroke-success"
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
        </svg>

        <div className="absolute" style={{ left: `${now}%`, top: `${y(share(today))}%` }}>
          <span className="absolute -m-1.5 size-3 rounded-full bg-success ring-2 ring-surface" />
          <span className="absolute right-2 bottom-2.5 text-sm/4 font-semibold text-success">
            {share(today).toFixed(1)}%
          </span>
        </div>

        {[
          { value: finish.high, top: `min(${y(finish.high)}%, calc(${y(finish.middle)}% - 1.25rem))` },
          { value: finish.low, top: `max(${y(finish.low)}%, calc(${y(finish.middle)}% + 1.25rem))` },
        ].map(label => (
          <span
            key={label.top}
            data-part="label"
            className="absolute left-full -translate-y-1/2 pl-3 text-foreground-70"
            style={{ top: label.top }}
          >
            {Math.round(label.value)}%
          </span>
        ))}
        {first !== undefined && first !== Math.round(finish.middle) && (
          <div
            className="absolute left-full w-2 -translate-y-1/2 border-t-2 border-foreground-60"
            style={{ top: `${y(first)}%` }}
          />
        )}
        <div className="absolute left-full" style={{ top: `${y(finish.middle)}%` }}>
          <span
            data-part="landing"
            className="absolute -m-1.5 size-3 rounded-full border-2 border-success bg-surface"
          />
          <span data-part="label" className="absolute -translate-y-1/2 pl-3 text-xl/6 font-semibold text-success">
            {Math.round(finish.middle)}%
          </span>
        </div>

        {picked !== undefined && pickedValue !== undefined && (
          <div className="pointer-events-none absolute inset-y-0 z-10" style={{ left: `${x(picked)}%` }}>
            <div className="h-full border-l border-dashed border-foreground-60" />
            <span
              className={clsx(
                'absolute -m-1.5 size-3 rounded-full border-2 border-success',
                pickedDay ? 'bg-surface' : 'bg-success'
              )}
              style={{ top: `${y(pickedValue)}%` }}
            />
            <div
              className={clsx(
                'absolute top-0 rounded-sm border border-border bg-surface px-2.5 py-1.5 whitespace-nowrap shadow-lg',
                x(picked) > 50 ? 'right-3' : 'left-3'
              )}
            >
              <div className="text-foreground-70">
                {formatDay(picked)}
                {pickedDay ? ', projected' : `, last ${BLOCK_WINDOW_HOURS} hours`}
              </div>
              <div className="text-sm/5 font-semibold text-foreground">
                {pickedDay ? `About ${Math.round(pickedValue)}%` : `${pickedValue.toFixed(1)}%`}
              </div>
              {pickedDay && (
                <div className="text-foreground-70">
                  Likely {Math.round(pickedDay.low)}% to {Math.round(pickedDay.high)}%
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      <div aria-hidden className="relative mt-2 text-muted">
        <span>{formatDay(start)}</span>
        <span
          className={clsx(
            'absolute left-0 font-semibold text-foreground',
            now > 78 ? '-ml-6 -translate-x-full' : '-translate-x-1/2'
          )}
          style={{ left: `${now}%` }}
        >
          Today
        </span>
        <span className="absolute right-0 translate-x-1/2 font-semibold text-foreground">{formatDay(activatesAt)}</span>
      </div>
      <p className="sr-only">
        {share(today).toFixed(1)}% now, against the half that must update. Projected:{' '}
        {days
          .slice(1)
          .map(
            day =>
              `${formatDay(day.time)}${day === finish ? ' at activation' : ''} about ${Math.round(day.middle)}%, likely ${Math.round(day.low)}% to ${Math.round(day.high)}%`
          )
          .join('; ')}
        .
      </p>
    </div>
  );
}
