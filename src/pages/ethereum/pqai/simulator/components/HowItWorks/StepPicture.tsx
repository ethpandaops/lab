import { useCallback, useEffect, useRef, type JSX } from 'react';

export type Step = 'today' | 'fork' | 'merge' | 'core' | 'repeat';

/** Places of the dots that stand for validators, and how many of them are left at the fork */
const DOTS = Array.from({ length: 32 }, (_, i) => ({ x: 3 + (i % 8) * 8, y: 6 + Math.floor(i / 8) * 8 }));
const LEFT = 16;
/** Heights of the bars that stand for validators by stake, and how many of them the core takes */
const BARS = [32, 29, 26, 22, 15, 11, 8, 6];
const SEATED = 4;
/** Corners of the four small validators that merge */
const SMALL = [
  { x: 0, y: 6 },
  { x: 12, y: 6 },
  { x: 0, y: 18 },
  { x: 12, y: 18 },
];
/** Rings that stand for runs: radius, and how much of the turn is held */
const RUNS = [
  { r: 16, held: 42 },
  { r: 11.5, held: 30 },
  { r: 7, held: 36 },
];

/** The pictures at rest. Parts that move carry a `data-part` */
const PICTURES: Record<Step, JSX.Element> = {
  today: (
    <g className="fill-primary">
      {DOTS.map(d => (
        <circle key={`${d.x}-${d.y}`} cx={d.x} cy={d.y} r={2.4} />
      ))}
    </g>
  ),
  fork: (
    <>
      {DOTS.map((d, i) => (
        <circle
          key={`${d.x}-${d.y}`}
          cx={d.x}
          cy={d.y}
          r={2.4}
          className={(i * 7) % DOTS.length < LEFT ? 'fill-primary' : 'fill-border'}
        />
      ))}
    </>
  ),
  merge: (
    <>
      {SMALL.map(({ x, y }) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={9} height={9} rx={1.5} className="fill-primary-40" />
      ))}
      <path d="M27 17h8m-3 -3 3 3-3 3" className="fill-none stroke-muted" strokeWidth={1.5} />
      <rect data-part="large" x={42} y={5} width={24} height={24} rx={3} className="origin-center fill-primary" />
      {SMALL.map(({ x, y }) => (
        <rect
          key={`${x}-${y}`}
          data-part="small"
          x={x}
          y={y}
          width={9}
          height={9}
          rx={1.5}
          className="fill-primary opacity-0"
        />
      ))}
    </>
  ),
  core: (
    <>
      {BARS.map((height, i) => (
        <rect
          key={height}
          data-part={i < SEATED ? 'seat' : undefined}
          x={i * 8.5}
          y={36 - height}
          width={6}
          height={height}
          rx={1}
          className={i < SEATED ? 'fill-primary' : 'fill-border'}
        />
      ))}
      <path d="M33 2v34" className="stroke-foreground" strokeDasharray="2 2" />
    </>
  ),
  repeat: (
    <g className="fill-none" strokeWidth={3}>
      {RUNS.map(({ r, held }) => (
        <g key={r}>
          <circle cx={18} cy={18} r={r} className="stroke-border" />
          <circle
            data-part="run"
            cx={18}
            cy={18}
            r={r}
            pathLength={100}
            strokeDasharray={`${held} 100`}
            transform="rotate(-90 18 18)"
            className="stroke-primary"
          />
        </g>
      ))}
    </g>
  ),
};

/** Milliseconds after the strip opens that each step's picture plays, so they read in order */
const STARTS: Partial<Record<Step, number>> = { merge: 200, core: 700, repeat: 1100 };
const EASE = 'cubic-bezier(0.2, 0, 0, 1)';

/** Plays a step once from `delay`. Each part ends where it rests, so a picture that never plays says the same */
function play(svg: SVGSVGElement, step: Step, delay: number): Animation[] {
  const part = (name: string): Element[] => [...svg.querySelectorAll(`[data-part="${name}"]`)];
  const animate = (element: Element, frames: Keyframe[], after: number, duration: number): Animation =>
    element.animate(frames, { delay: delay + after, duration, easing: EASE, fill: 'backwards' });
  if (step === 'merge') {
    return [
      ...part('small').map((element, i) => {
        const { x, y } = SMALL[i] ?? { x: 0, y: 0 };
        const move = `translate(${54 - 4.5 - x}px, ${17 - 4.5 - y}px)`;
        return animate(
          element,
          [
            { opacity: 1, transform: 'none' },
            { opacity: 1, transform: move },
          ],
          i * 50,
          380
        );
      }),
      ...part('large').map(element =>
        animate(element, [{ clipPath: 'circle(0%)' }, { clipPath: 'circle(75%)' }], 300, 280)
      ),
    ];
  }
  if (step === 'core') {
    return part('seat').map((element, i) =>
      animate(element, [{ fill: 'var(--color-border)' }, { fill: 'var(--color-primary)' }], i * 90, 260)
    );
  }
  if (step === 'repeat') {
    return part('run').map((element, i) =>
      animate(element, [{ strokeDasharray: '0 100' }, { strokeDasharray: `${RUNS[i]?.held ?? 0} 100` }], i * 220, 420)
    );
  }
  return [];
}

/**
 * One step as a picture. Merging, filling the core and repeating move once when they come into view and again when pointed
 * at, because those are changes a still can only imply. With reduced motion on they stay still.
 */
export function StepPicture({ step }: { step: Step }): JSX.Element {
  const svgRef = useRef<SVGSVGElement>(null);
  const playingRef = useRef<Animation[]>([]);
  const start = useCallback(
    (delay: number): void => {
      const svg = svgRef.current;
      if (!svg || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      if (playingRef.current.some(animation => animation.playState !== 'finished')) return;
      playingRef.current = play(svg, step, delay);
    },
    [step]
  );
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        start(STARTS[step] ?? 0);
        observer.disconnect();
      },
      { threshold: 1 }
    );
    observer.observe(svg);
    return () => {
      observer.disconnect();
      playingRef.current.forEach(animation => animation.cancel());
      playingRef.current = [];
    };
  }, [start, step]);
  return (
    <svg
      ref={svgRef}
      viewBox="0 0 72 36"
      aria-hidden
      onPointerEnter={() => start(0)}
      className="h-9 w-18 shrink-0 overflow-visible max-md:h-12 max-md:w-24"
    >
      {PICTURES[step]}
    </svg>
  );
}
