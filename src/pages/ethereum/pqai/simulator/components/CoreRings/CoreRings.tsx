import { useEffect, useLayoutEffect, useMemo, useRef, useState, type JSX, type MouseEvent } from 'react';
import clsx from 'clsx';

import { THRESHOLDS } from '@/pages/ethereum/pqai/orbit/constants';
import { percent } from '@/pages/ethereum/pqai/orbit/utils/format';

import { advance, bandOf, inShapeOf, type Band } from './band';
import type { CoreRingsProps } from './CoreRings.types';
import { namesOf } from './names';
import { channels, createPainter, type PaintedBand } from './paint';

/** The drawing's size in its own units. Radii below share them */
const SIZE = 400;
const CENTER = SIZE / 2;
const RUNS = { from: 122, to: 186 };
const TODAY = { from: 104, to: 116 };
/** With a pinned scenario between today's core and the runs, each gets a little less */
const COMPARED = { runs: { from: 134, to: 186 }, pinned: { from: 108, to: 128 }, today: { from: 94, to: 102 } };
/** Pixels drawn for each CSS pixel. A plain screen scales them down, which is what makes the edges smooth */
const RATIO = 2;

/**
 * Milliseconds in which the band covers about two thirds of the way left to go. It always heads for the newest answer
 * from wherever it is, so nothing queues while a slider moves, and it settles in under half a second.
 */
const PACE_MS = 80;
/** Longest step a frame may take, so a slow frame doesn't jump */
const STEP_MS = 64;
/** On first load the runs arrive ring by ring */
const FILL_MS = 900;
const TURN = Math.PI * 2;

const easeInOut = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2);
const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Whatever is on screen, by band, and how much of the runs has arrived */
interface Shown {
  bands: Map<string, Band>;
  filled: number;
}

/**
 * The core as rings: today's inside and one more for every run around it, each split by holder clockwise from twelve
 * o'clock, with ⅓, ½ and ⅔ of the way round marked. The fewest holders that pass the mark in focus are brightest.
 * Pointing at a ring reads out that run, and at a name or a colour that holder.
 */
export function CoreRings({
  parts,
  lines,
  today,
  pinned,
  focus,
  holder,
  onHover,
  onSelect,
  active,
  onActive,
  label,
  children,
}: CoreRingsProps): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const shownRef = useRef<Shown>({ bands: new Map(), filled: 0 });
  const drawRef = useRef<() => void>(() => {});
  const [paint] = useState(createPainter);
  const palette = useMemo(() => parts.map(p => channels(p.color)), [parts]);
  const hasPinned = pinned !== null;
  const radii = useMemo(() => (hasPinned ? COMPARED : { runs: RUNS, pinned: RUNS, today: TODAY }), [hasPinned]);

  const targets = useMemo(
    () =>
      new Map([
        ...(today ? [['today', bandOf([today], parts, holder)] as const] : []),
        ...(pinned ? [['pinned', bandOf(pinned, parts, holder)] as const] : []),
        ['runs', bandOf(lines, parts, holder)],
      ]),
    [today, pinned, lines, parts, holder]
  );

  useLayoutEffect(() => {
    drawRef.current = () => {
      const canvas = canvasRef.current;
      const context = canvas?.getContext('2d');
      if (!canvas || !context) return;
      const size = Math.round(canvas.clientWidth * RATIO);
      if (size === 0) return;
      if (canvas.width !== size) {
        canvas.width = size;
        canvas.height = size;
      }
      const unit = size / SIZE;
      const { bands, filled } = shownRef.current;
      const painted = (['today', 'pinned', 'runs'] as const).flatMap((key): PaintedBand[] => {
        const band = bands.get(key);
        const { from, to } = radii[key];
        return band ? [{ inner: from * unit, outer: to * unit, band, filled: key === 'runs' ? filled : 1 }] : [];
      });
      paint(context, size, painted, palette);
    };
  });

  useEffect(() => {
    const shown = shownRef.current;
    shown.bands = new Map(
      [...targets].map(([key, target]) => {
        const now = shown.bands.get(key);
        return [key, now ? inShapeOf(target, now) : structuredClone(target)];
      })
    );
    const move = (part: number): boolean =>
      [...targets].map(([key, target]) => advance(shown.bands.get(key) ?? target, target, part)).every(Boolean);
    if (reducedMotion()) {
      shown.filled = 1;
      move(1);
      drawRef.current();
      return;
    }
    let frame = 0;
    let last = performance.now();
    let spent = shown.filled < 1 ? 0 : FILL_MS;
    const step = (now: number): void => {
      const passed = Math.min(STEP_MS, Math.max(0, now - last));
      last = now;
      spent += passed;
      shown.filled = Math.max(shown.filled, easeInOut(Math.min(1, spent / FILL_MS)));
      const settled = move(1 - Math.exp(-passed / PACE_MS));
      drawRef.current();
      if (!settled || shown.filled < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [targets]);

  useEffect(() => drawRef.current(), [palette, radii]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => drawRef.current());
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  const names = useMemo(() => namesOf(parts, radii.runs.to), [parts, radii]);
  /** The run and the part under the pointer. Off the runs, neither */
  const at = (event: MouseEvent<HTMLCanvasElement>): { row: number | null; id: string | null } => {
    const box = event.currentTarget.getBoundingClientRect();
    const [dx, dy] = [event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2];
    const radius = (Math.hypot(dx, dy) / box.width) * SIZE;
    const { from, to } = radii.runs;
    if (radius < from || radius >= to) return { row: null, id: null };
    const row = Math.floor(((radius - from) / (to - from)) * lines.length);
    const line = lines[row];
    const turned = (Math.atan2(dx, -dy) / TURN + 1) % 1;
    const part = parts.find((_, k) => {
      const start = line?.starts[k] ?? 0;
      return turned >= start && turned < start + (line?.shares[k] ?? 0);
    });
    return { row, id: part?.id ?? null };
  };

  return (
    <div className="@container w-full select-none">
      <div className="@2xl:px-36">
        <div className="mx-auto max-w-lg">
          <div className="relative mx-auto aspect-square w-full max-w-lg lg:max-w-svh-less-79 lg:min-w-56 @7xl/page:max-w-lg">
            <canvas
              ref={canvasRef}
              role="img"
              aria-label={label}
              onPointerMove={event => event.pointerType === 'mouse' && onActive(at(event).row)}
              onPointerLeave={event => event.pointerType === 'mouse' && onActive(null)}
              onClick={event => {
                const { id } = at(event);
                if (id) onSelect(id);
              }}
              className="size-full cursor-pointer touch-manipulation"
            />
            <svg
              viewBox={`${-CENTER} ${-CENTER} ${SIZE} ${SIZE}`}
              aria-hidden
              className="pointer-events-none absolute inset-0 size-full overflow-visible"
            >
              {active !== null &&
                [-0.7, 0.7].map(aside => (
                  <circle
                    key={aside}
                    r={radii.runs.from + ((active + 0.5) / lines.length) * (radii.runs.to - radii.runs.from) + aside}
                    className="fill-none stroke-foreground"
                    strokeWidth={0.8}
                  />
                ))}
              {THRESHOLDS.map((t, i) => {
                const [x, y] = [Math.sin(t.share * TURN), -Math.cos(t.share * TURN)];
                const inFocus = i === focus;
                return (
                  <g key={t.id} className={clsx('transition-opacity', !inFocus && 'opacity-60')}>
                    <line
                      x1={x * (radii.today.from - 3)}
                      y1={y * (radii.today.from - 3)}
                      x2={x * (radii.runs.to + 3)}
                      y2={y * (radii.runs.to + 3)}
                      className="stroke-foreground"
                      strokeWidth={inFocus ? 2.5 : 1}
                      strokeDasharray={inFocus ? undefined : '3 3'}
                    />
                    <text
                      x={x * (radii.today.from - 16)}
                      y={y * (radii.today.from - 16)}
                      textAnchor="middle"
                      dominantBaseline="central"
                      className={clsx('fill-foreground', inFocus ? 'text-lg font-semibold' : 'text-sm')}
                    >
                      {t.label}
                    </text>
                  </g>
                );
              })}
              <g className="hidden @2xl:block">
                {names.map(({ part, right, rim, x, y }) => (
                  <polyline
                    key={part.id}
                    points={`${rim.x * 1.015},${rim.y * 1.015} ${rim.x * 1.05},${rim.y * 1.05} ${x - (right ? 3 : -3)},${y}`}
                    className={clsx(
                      'fill-none stroke-muted-50 transition-opacity',
                      holder !== null && holder !== part.id && 'opacity-30'
                    )}
                    strokeWidth={0.8}
                  />
                ))}
              </g>
            </svg>
            <div className="pointer-events-none absolute inset-x-1/4 top-1/4 bottom-1/3 flex flex-col items-center justify-center text-center *:pointer-events-auto">
              {children}
            </div>
            {names.map(({ part, right, x, y }) => (
              <button
                key={part.id}
                type="button"
                tabIndex={-1}
                aria-hidden
                onPointerEnter={() => onHover(part.id)}
                onPointerLeave={() => onHover(null)}
                onClick={() => onSelect(part.id)}
                className={clsx(
                  'absolute hidden -translate-y-1/2 cursor-pointer items-center gap-1.5 text-sm/5 whitespace-nowrap transition-opacity @2xl:flex',
                  !right && '-translate-x-full flex-row-reverse',
                  holder !== null && holder !== part.id && 'opacity-40'
                )}
                style={{ left: `${((x + CENTER) / SIZE) * 100}%`, top: `${((y + CENTER) / SIZE) * 100}%` }}
              >
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: part.color }} />
                <span className="font-medium text-foreground">{part.name}</span>
                <span className="text-muted tabular-nums">{percent(part.share, 0)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
