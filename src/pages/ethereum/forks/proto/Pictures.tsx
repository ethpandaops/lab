import { useCallback, useEffect, useRef, type JSX, type ReactNode } from 'react';

const EASE = 'cubic-bezier(0.2, 0, 0, 1)';
type Play = (svg: SVGSVGElement) => Animation[];

function Picture({ children, play, className }: { children: ReactNode; play?: Play; className?: string }): JSX.Element {
  const ref = useRef<SVGSVGElement>(null);
  const playing = useRef<Animation[]>([]);
  const start = useCallback(() => {
    const svg = ref.current;
    if (!svg || !play || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (playing.current.some(a => a.playState !== 'finished')) return;
    playing.current = play(svg);
  }, [play]);
  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        start();
        observer.disconnect();
      },
      { threshold: 1 }
    );
    observer.observe(svg);
    return () => {
      observer.disconnect();
      playing.current.forEach(a => a.cancel());
    };
  }, [start]);
  return (
    <svg
      ref={ref}
      viewBox="0 0 160 56"
      aria-hidden
      onPointerEnter={start}
      className={className ?? 'h-14 w-40 overflow-visible'}
    >
      {children}
    </svg>
  );
}

const parts = (svg: SVGSVGElement, name: string): Element[] => [...svg.querySelectorAll(`[data-part="${name}"]`)];
const go = (el: Element, frames: Keyframe[], delay: number, duration: number): Animation =>
  el.animate(frames, { delay, duration, easing: EASE, fill: 'backwards' });

function Chain({ xs, y = 16 }: { xs: number[]; y?: number }): JSX.Element {
  return (
    <>
      {xs.map((x, i) => (
        <g key={x}>
          {i > 0 && <path d={`M${x - 10} ${y + 12}h10`} className="stroke-muted-50" strokeWidth={2} />}
          <rect
            x={x}
            y={y}
            width={24}
            height={24}
            rx={4}
            className="fill-success-20 stroke-success"
            strokeWidth={1.5}
          />
        </g>
      ))}
    </>
  );
}

const rejectPlay: Play = svg => [
  ...parts(svg, 'bad').map(el =>
    go(
      el,
      [
        { transform: 'translateX(46px)', opacity: 0 },
        { transform: 'translateX(0)', opacity: 1 },
      ],
      150,
      600
    )
  ),
  ...parts(svg, 'x').map(el =>
    go(el, [{ transform: 'scale(0)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }], 700, 300)
  ),
];

/** A block that holds an attester slashing is turned away from the chain */
export function RejectPicture(): JSX.Element {
  return (
    <Picture play={rejectPlay}>
      <Chain xs={[2, 36, 70]} />
      <path d="M98 10v36" className="stroke-foreground" strokeWidth={1.5} strokeDasharray="3 3" />
      <g data-part="bad">
        <rect
          x={112}
          y={16}
          width={24}
          height={24}
          rx={4}
          className="fill-surface stroke-danger"
          strokeWidth={1.5}
          strokeDasharray="4 3"
        />
        <rect x={119} y={23} width={10} height={10} rx={1.5} className="fill-danger" transform="rotate(45 124 28)" />
      </g>
      <g data-part="x" className="origin-center" style={{ transformBox: 'fill-box' }}>
        <circle cx={137} cy={15} r={7.5} className="fill-danger" />
        <path d="M134 12l6 6m0-6l-6 6" className="stroke-on-solid" strokeWidth={1.8} strokeLinecap="round" />
      </g>
    </Picture>
  );
}

const WALL = Array.from({ length: 20 }, (_, i) => ({ x: 108 + (i % 5) * 11, y: 10 + Math.floor(i / 5) * 12 }));
const shieldPlay: Play = svg => [
  ...parts(svg, 'ray').map((el, i) => go(el, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 100 + i * 60, 450)),
  ...parts(svg, 'wall').map(el => go(el, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], 0, 350)),
];

/** One proof that would reach many validators is stopped before it does */
export function ShieldPicture(): JSX.Element {
  return (
    <Picture play={shieldPlay}>
      <rect
        x={6}
        y={14}
        width={22}
        height={28}
        rx={3}
        className="fill-danger-10 stroke-danger"
        strokeWidth={1.5}
        strokeDasharray="4 3"
      />
      <path d="M11 22h12M11 28h12M11 34h7" className="stroke-danger" strokeWidth={1.5} strokeLinecap="round" />
      {[8, 18, 28, 38, 48].map(y => (
        <path
          key={y}
          data-part="ray"
          d={`M32 28L82 ${y}`}
          pathLength={1}
          strokeDasharray="1 1"
          className="stroke-danger-50"
          strokeWidth={1.5}
        />
      ))}
      <rect
        data-part="wall"
        x={84}
        y={2}
        width={5}
        height={52}
        rx={2.5}
        className="origin-center fill-foreground"
        style={{ transformBox: 'fill-box' }}
      />
      {WALL.map(d => (
        <circle key={`${d.x}-${d.y}`} cx={d.x} cy={d.y} r={3.6} className="fill-success" />
      ))}
    </Picture>
  );
}

const togglePlay: Play = svg => [
  ...parts(svg, 'knob').map(el =>
    go(el, [{ transform: 'translateX(18px)' }, { transform: 'translateX(0)' }], 400, 350)
  ),
  ...parts(svg, 'track').map(el =>
    go(el, [{ fill: 'var(--color-success)' }, { fill: 'var(--color-muted-40)' }], 400, 350)
  ),
];

/** The rule that pauses is switched off, the others stay on */
export function TogglePicture(): JSX.Element {
  return (
    <Picture play={togglePlay}>
      <rect data-part="track" x={4} y={4} width={38} height={20} rx={10} className="fill-muted-40" />
      <circle data-part="knob" cx={14} cy={14} r={7} className="fill-surface" />
      <rect x={52} y={11} width={64} height={6} rx={3} className="fill-muted-30" />
      <rect x={4} y={32} width={38} height={20} rx={10} className="fill-success" />
      <circle cx={32} cy={42} r={7} className="fill-surface" />
      <rect x={52} y={39} width={84} height={6} rx={3} className="fill-success-40" />
    </Picture>
  );
}

const majorityPlay: Play = svg =>
  parts(svg, 'follow').map((el, i) =>
    go(
      el,
      [
        { opacity: 0, transform: 'translateX(-10px)' },
        { opacity: 1, transform: 'none' },
      ],
      150 + i * 220,
      350
    )
  );

/** Updated blocks carry one chain that nodes on the old version follow too */
export function MajorityPicture(): JSX.Element {
  return (
    <Picture play={majorityPlay}>
      {[0, 1, 2, 3].map(i => (
        <g key={i} data-part="follow">
          {i > 0 && <path d={`M${4 + i * 38 - 14} 28h14`} className="stroke-muted-50" strokeWidth={2} />}
          <rect
            x={4 + i * 38}
            y={16}
            width={24}
            height={24}
            rx={4}
            className={i === 2 ? 'fill-warning-20 stroke-warning' : 'fill-success-20 stroke-success'}
            strokeWidth={1.5}
          />
        </g>
      ))}
    </Picture>
  );
}
