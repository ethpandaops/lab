import type { JSX } from 'react';
import type { ForecastPoint } from '@/pages/ethereum/forks/utils/release-projection';
import {
  totalCount,
  type ReleaseState,
  type StateCounts,
  type TrendPoint,
} from '@/pages/ethereum/forks/utils/required-releases';

/** A picture of a panel's method, drawn at rest as its last step leaves it, and how it plays through the steps */
export interface NoteScene {
  still: JSX.Element;
  play: (svg: SVGSVGElement) => Animation[];
}

/** How long each step of a scene lasts */
export const STEP_MS = 1300;
export const SCENE_WIDTH = 288;
export const SCENE_HEIGHT = 64;
const EASE = 'cubic-bezier(0.4, 0, 0.2, 1)';

const parts = (svg: SVGSVGElement, name: string): SVGElement[] => [
  ...svg.querySelectorAll<SVGElement>(`[data-part="${name}"]`),
];
/** Plays a part from a step on. It holds its first frame until then and ends where it rests */
const animate = (element: Element, frames: Keyframe[], step: number, duration: number, delay = 0): Animation =>
  element.animate(frames, { delay: step * STEP_MS + delay, duration, easing: EASE, fill: 'backwards' });
const appear = (svg: SVGSVGElement, name: string, step: number, stagger = 0): Animation[] =>
  parts(svg, name).map((el, i) => animate(el, [{ opacity: 0 }, { opacity: 1 }], step, 350, i * stagger));
const vanish = (svg: SVGSVGElement, name: string, step: number): Animation[] =>
  parts(svg, name).map(el => animate(el, [{ opacity: 1 }, { opacity: 0 }], step, 350));

const SQUARES = 20;
/** Squares of the one group a scene follows */
const OWN_SQUARES = 10;
const SQUARE = 12;
const APART = 14.5;
const TOGETHER = 13;
/** Mixes the states up while the squares stand in the order the blocks came in; it shares no factor with SQUARES */
const MIX = 7;
const ORDER: readonly ReleaseState[] = ['updated', 'old', 'unknown'];

/** The states of `squares` squares, in the proportions of the counts, with at least one for each state there is */
function share(counts: StateCounts, squares: number): ReleaseState[] {
  const exact = ORDER.map(state => ({ state, size: (counts[state] / totalCount(counts)) * squares }));
  const sizes = new Map(exact.map(({ state, size }) => [state, size > 0 ? Math.max(1, Math.floor(size)) : 0]));
  const rest = [...exact].sort((a, b) => (b.size % 1) - (a.size % 1));
  const missing = squares - [...sizes.values()].reduce((sum, size) => sum + size, 0);
  for (let i = 0, added = 0; added < missing && i < squares * ORDER.length; i++) {
    const { state, size } = rest[i % rest.length]!;
    if (!(size > 0)) continue;
    sizes.set(state, sizes.get(state)! + 1);
    added++;
  }
  return ORDER.flatMap(state => Array.from({ length: sizes.get(state)! }, () => state)).slice(0, squares);
}

/**
 * Blocks come in, are read, take the colour of what they are, and close up into a bar that gives the share. With
 * `isGroup` the second step keeps one group's blocks. With `isKnown` the last leaves out what can't be told.
 */
export function blocksScene({
  counts,
  isGroup = false,
  isKnown,
  result,
}: {
  counts: StateCounts;
  isGroup?: boolean;
  isKnown: boolean;
  /** The updated share as the panel shows it */
  result: string;
}): NoteScene {
  const own = isGroup ? OWN_SQUARES : SQUARES;
  const states = share(counts, own);
  const updated = states.filter(state => state === 'updated').length;
  const slots = Array.from({ length: SQUARES }, (_, i) => (i * MIX) % SQUARES);
  return {
    still: (
      <>
        {slots.map((slot, i) => {
          const state = states[i];
          const isLeftOut = !state || (isKnown && state === 'unknown');
          return (
            <g key={slot} data-part="square" data-slot={slot} style={{ transform: `translateX(${i * TOGETHER}px)` }}>
              <g data-part={!state ? 'other' : isLeftOut ? 'left-out' : undefined} opacity={isLeftOut ? 0 : undefined}>
                <g data-part="arrives" data-slot={slot}>
                  <rect y={8} width={SQUARE} height={SQUARE} rx={2} className="fill-surface stroke-foreground-40" />
                  <path data-part="writing" d="M3 14h6" opacity={0} className="stroke-foreground" strokeWidth={2} />
                  {state && (
                    <g data-part="state">
                      <rect y={8} width={SQUARE} height={SQUARE} rx={2} className="fill-surface" />
                      {state === 'unknown' ? (
                        <rect
                          x={0.5}
                          y={8.5}
                          width={SQUARE - 1}
                          height={SQUARE - 1}
                          rx={1.5}
                          className="fill-none stroke-foreground-60"
                          strokeDasharray="2.5 2"
                        />
                      ) : (
                        <rect
                          y={8}
                          width={SQUARE}
                          height={SQUARE}
                          rx={2}
                          className={state === 'updated' ? 'fill-success' : 'fill-foreground-25'}
                        />
                      )}
                    </g>
                  )}
                </g>
              </g>
            </g>
          );
        })}
        <g data-part="result">
          {updated > 0 && (
            <path
              d={`M0.75 28v5h${updated * TOGETHER - 2.5}v-5`}
              className="fill-none stroke-success"
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
          )}
          <text x={0} y={54} className="fill-success text-lg font-semibold tabular-nums">
            {result}
          </text>
        </g>
      </>
    ),
    play: svg => [
      ...parts(svg, 'arrives').map(el =>
        animate(el, [{ opacity: 0 }, { opacity: 1 }], 0, 250, Number(el.dataset.slot) * 40)
      ),
      ...(isGroup
        ? vanish(svg, 'other', 1)
        : parts(svg, 'writing').map(el =>
            animate(el, [{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 1 }], 1, STEP_MS)
          )),
      ...appear(svg, 'state', 2),
      ...vanish(svg, 'left-out', 3),
      ...parts(svg, 'square').map(el =>
        animate(
          el,
          [{ transform: `translateX(${Number(el.dataset.slot) * APART}px)` }, { transform: el.style.transform }],
          3,
          650,
          isKnown ? 350 : 0
        )
      ),
      ...parts(svg, 'result').map(el => animate(el, [{ opacity: 0 }, { opacity: 1 }], 3, 350, isKnown ? 950 : 600)),
    ],
  };
}

/** Ways past releases went on from here, as shares of the height above it */
const PAST = [0.85, 0.6, 0.42, 0.25];

/** The measured line, past releases beside each other, the line they give, and its range. Shares are 0-1 */
export function chartScene({
  trend,
  points,
  middle,
}: {
  trend: TrendPoint[];
  /** The projection, when there is one */
  points?: ForecastPoint[];
  /** The projected share as the panel shows it */
  middle: string;
}): NoteScene {
  const measured = trend.map(({ time, counts }) => ({ time, share: counts.updated / totalCount(counts) }));
  const start = measured[0]?.time ?? 0;
  const end = points?.at(-1)?.time ?? measured.at(-1)?.time ?? 1;
  const top = Math.max(0.1, ...measured.map(({ share }) => share), ...(points ?? []).map(({ high }) => high)) * 1.08;
  const width = SCENE_WIDTH - 44;
  const x = (time: number): number => ((time - start) / Math.max(1, end - start)) * width;
  const y = (value: number): number => 58 - (value / top) * 54;
  const line = (list: Array<[number, number]>): string => `M${list.map(pair => pair.join(' ')).join('L')}`;
  const tip = measured.at(-1);
  const [tipX, tipY] = tip ? [x(tip.time), y(tip.share)] : [0, 0];
  const last = points?.at(-1);
  return {
    still: (
      <>
        <path d={`M0 59.5H${width}`} className="stroke-border" />
        {points && last && (
          <>
            <path
              data-part="range"
              d={`${line(points.map(({ time, high }) => [x(time), y(high)]))}L${[...points]
                .reverse()
                .map(({ time, low }) => `${x(time)} ${y(low)}`)
                .join('L')}Z`}
              className="fill-success-20"
            />
            <g data-part="past" opacity={0}>
              {PAST.map(part => (
                <path
                  key={part}
                  d={`M${tipX} ${tipY}C${tipX + 30} ${tipY - tipY * part * 0.9} ${tipX + 70} ${tipY - tipY * part} ${width} ${tipY - tipY * part}`}
                  className="fill-none stroke-foreground-40"
                  strokeWidth={1.5}
                />
              ))}
            </g>
            <path
              data-part="ahead"
              d={line(points.map(point => [x(point.time), y(point.middle)]))}
              className="fill-none stroke-success"
              strokeWidth={2}
              strokeDasharray="5 4"
            />
            <text
              data-part="result"
              x={width + 6}
              y={y(last.middle) + 6}
              className="fill-success text-lg font-semibold tabular-nums"
            >
              {middle}
            </text>
          </>
        )}
        <path
          data-part="measured"
          d={line(measured.map(({ time, share }) => [x(time), y(share)]))}
          pathLength={1}
          strokeDasharray="1 1"
          className="fill-none stroke-success"
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
        <circle data-part="now" cx={tipX} cy={tipY} r={4} className="fill-success" />
      </>
    ),
    play: svg => [
      ...parts(svg, 'measured').map(el =>
        animate(el, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 0, STEP_MS * 0.8)
      ),
      ...parts(svg, 'now').map(el => animate(el, [{ opacity: 0 }, { opacity: 1 }], 0, 200, STEP_MS * 0.75)),
      ...parts(svg, 'past').map(el =>
        animate(
          el,
          [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }],
          1,
          STEP_MS * 1.6
        )
      ),
      ...parts(svg, 'ahead').map(el =>
        animate(el, [{ clipPath: 'inset(-9px 100% -9px 0)' }, { clipPath: 'inset(-9px 0 -9px 0)' }], 2, STEP_MS * 0.8)
      ),
      ...appear(svg, 'range', 3),
      ...appear(svg, 'result', 3),
    ],
  };
}
