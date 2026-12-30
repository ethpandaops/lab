import { useCallback, useEffect, useRef, type JSX, type ReactNode } from 'react';
import clsx from 'clsx';
import type { ReleasePictureName } from '@/pages/ethereum/forks/utils/required-releases';

type Play = (svg: SVGSVGElement) => Animation[];

const EASE = 'cubic-bezier(0.2, 0, 0, 1)';
/** Left edges of the blocks on the chain the pictures draw */
const CHAIN = [2, 36, 70];
/** The nodes that one talks to */
const PEERS = [
  { x: 86, y: 8 },
  { x: 104, y: 28 },
  { x: 86, y: 48 },
];
const VALIDATORS = Array.from({ length: 20 }, (_, i) => ({ x: 108 + (i % 5) * 11, y: 10 + Math.floor(i / 5) * 12 }));

const parts = (svg: SVGSVGElement, name: string): Element[] => [...svg.querySelectorAll(`[data-part="${name}"]`)];

/** Plays a part once. Each part ends where it rests, so a picture that never plays says the same */
const animate = (element: Element, frames: Keyframe[], delay: number, duration: number): Animation =>
  element.animate(frames, { delay, duration, easing: EASE, fill: 'backwards' });

/** A node or validator client at `x`, updated: `filled` covers its old self from the bottom up, and the arrow marks it */
function Updated({ x, part, children }: { x: number; part: string; children: ReactNode }): JSX.Element {
  return (
    <g transform={`translate(${x} 48)`}>
      <rect
        y={-40}
        width={40}
        height={40}
        rx={6}
        className="fill-foreground-5 stroke-foreground-40"
        strokeWidth={1.5}
        strokeDasharray="4 3"
        opacity={0}
        data-part={`${part}-old`}
      />
      <rect data-part={`${part}-filled`} y={-40} width={40} height={40} rx={6} className="fill-surface" />
      <rect data-part={`${part}-filled`} y={-40} width={40} height={40} rx={6} className="fill-success-20" />
      <rect
        data-part={`${part}-marked`}
        y={-40}
        width={40}
        height={40}
        rx={6}
        className="fill-none stroke-success"
        strokeWidth={1.5}
      />
      <g transform="translate(20 -20)">{children}</g>
      <g transform="translate(39 -39)">
        <g data-part={`${part}-marked`}>
          <circle r={8} className="fill-success stroke-surface" strokeWidth={2} />
          <path
            d="M0 3.5V-3.5M-3 -0.7L0 -3.7L3 -0.7"
            className="fill-none stroke-surface"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </g>
    </g>
  );
}

const SERVER = (
  <>
    {[-10, 2].map(y => (
      <g key={y}>
        <rect x={-12} y={y} width={24} height={8} rx={2} className="fill-foreground" />
        <circle cx={-7.5} cy={y + 4} r={1.4} className="fill-surface" />
      </g>
    ))}
  </>
);

/** A box turning updated: filled from the bottom, then marked */
const playUpdate = (svg: SVGSVGElement, part: string, delay: number): Animation[] => [
  ...parts(svg, `${part}-filled`).map(el =>
    animate(el, [{ transform: 'scaleY(0)' }, { transform: 'none' }], delay, 550)
  ),
  ...parts(svg, `${part}-old`).map(el =>
    animate(el, [{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], delay, 600)
  ),
  ...parts(svg, `${part}-marked`).map(el => animate(el, [{ opacity: 0 }, { opacity: 1 }], delay + 350, 250)),
];

/** Each picture at rest, whose moving parts carry a `data-part`, and how those parts play */
const PICTURES: Record<ReleasePictureName, { width?: number; still: JSX.Element; play: Play }> = {
  'reject-block': {
    still: (
      <>
        {CHAIN.map((x, i) => (
          <g key={x}>
            {i > 0 && <path d={`M${x - 10} 28h10`} className="stroke-foreground-25" strokeWidth={2} />}
            <rect
              x={x}
              y={16}
              width={24}
              height={24}
              rx={4}
              className="fill-success-20 stroke-success"
              strokeWidth={1.5}
            />
          </g>
        ))}
        <path d="M98 10v36" className="stroke-foreground" strokeWidth={1.5} strokeDasharray="3 3" />
        <g data-part="bad">
          <rect
            x={112}
            y={16}
            width={24}
            height={24}
            rx={4}
            className="fill-surface stroke-foreground-60"
            strokeWidth={1.5}
            strokeDasharray="4 3"
          />
          <rect
            x={119}
            y={23}
            width={10}
            height={10}
            rx={1.5}
            className="fill-foreground"
            transform="rotate(45 124 28)"
          />
        </g>
        <g transform="translate(137 15)">
          <g data-part="x">
            <circle r={7.5} className="fill-foreground" />
            <path d="M-3 -3l6 6m0-6l-6 6" className="stroke-surface" strokeWidth={1.8} strokeLinecap="round" />
          </g>
        </g>
      </>
    ),
    // Comes in towards the chain, stops at the line, is turned back, and is marked
    play: svg => [
      ...parts(svg, 'bad').map(el =>
        animate(
          el,
          [
            { transform: 'translateX(44px)', opacity: 0 },
            { transform: 'translateX(-12px)', opacity: 1, offset: 0.55 },
            { transform: 'translateX(-12px)', offset: 0.65 },
            { transform: 'none' },
          ],
          100,
          1100
        )
      ),
      ...parts(svg, 'x').map(el => animate(el, [{ opacity: 0 }, { opacity: 1 }], 1050, 250)),
    ],
  },
  'shield-validators': {
    still: (
      <>
        <rect
          x={6}
          y={14}
          width={22}
          height={28}
          rx={3}
          className="fill-foreground-5 stroke-foreground-60"
          strokeWidth={1.5}
          strokeDasharray="4 3"
        />
        <path d="M11 22h12M11 28h12M11 34h7" className="stroke-foreground-60" strokeWidth={1.5} strokeLinecap="round" />
        {[8, 18, 28, 38, 48].map(y => (
          <path
            key={y}
            data-part="ray"
            d={`M32 28L82 ${y}`}
            pathLength={1}
            strokeDasharray="1 1"
            className="stroke-foreground-40"
            strokeWidth={1.5}
          />
        ))}
        <g transform="translate(86.5 28)">
          <rect data-part="wall" x={-2.5} y={-26} width={5} height={52} rx={2.5} className="fill-foreground" />
        </g>
        {VALIDATORS.map(d => (
          <circle key={`${d.x}-${d.y}`} cx={d.x} cy={d.y} r={3.6} className="fill-success" />
        ))}
      </>
    ),
    // The wall goes up, the proof fires, and the validators behind the wall stay as they are
    play: svg => [
      ...parts(svg, 'wall').map(el => animate(el, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], 0, 350)),
      ...parts(svg, 'ray').map((el, i) =>
        animate(el, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 450 + i * 50, 380)
      ),
    ],
  },
  'off-for-a-while': {
    still: (
      <>
        <rect x={2} y={18} width={42} height={20} rx={4} className="fill-success" />
        <rect
          x={49}
          y={18}
          width={58}
          height={20}
          rx={4}
          className="fill-none stroke-foreground-60"
          strokeWidth={1.5}
          strokeDasharray="4 3"
        />
        <g transform="translate(78 28)">
          <path
            data-part="pause"
            d="M-3 -4v8m6 -8v8"
            className="stroke-foreground"
            strokeWidth={2.5}
            strokeLinecap="round"
          />
        </g>
        <g transform="translate(49 18)">
          <rect data-part="closing" width={58} height={20} rx={4} className="fill-success" opacity={0} />
        </g>
        <g transform="translate(112 18)">
          <rect data-part="after" width={42} height={20} rx={4} className="fill-success" />
        </g>
      </>
    ),
    // Runs on, closes into the pause, and opens again after it
    play: svg => [
      ...parts(svg, 'closing').map(el =>
        animate(
          el,
          [
            { opacity: 1, transform: 'none' },
            { opacity: 1, transform: 'none', offset: 0.3 },
            { opacity: 1, transform: 'scaleX(0)', offset: 0.99 },
            { opacity: 0, transform: 'scaleX(0)' },
          ],
          0,
          750
        )
      ),
      ...parts(svg, 'pause').map(el => animate(el, [{ opacity: 0 }, { opacity: 1 }], 600, 300)),
      ...parts(svg, 'after').map(el =>
        animate(el, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], 1150, 500)
      ),
    ],
  },
  'update-both': {
    width: 112,
    still: (
      <>
        <path d="M41 28h20" className="stroke-foreground-25" strokeWidth={2} />
        <path
          data-part="wire"
          d="M41 28h20"
          pathLength={1}
          strokeDasharray="1 1"
          className="stroke-success"
          strokeWidth={2}
        />
        <Updated x={1} part="node">
          {SERVER}
        </Updated>
        <Updated x={61} part="client">
          <path d="M0 -13L11 -9V-1C11 6 6 10.5 0 13C-6 10.5 -11 6 -11 -1V-9Z" className="fill-foreground" />
          <path
            d="M-4.5 -0.5L-1.2 2.8L4.8 -3.6"
            className="fill-none stroke-surface"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Updated>
      </>
    ),
    // The beacon node updates, then the validator client, whose shield stays up all along
    play: svg => [
      ...playUpdate(svg, 'node', 0),
      ...parts(svg, 'wire').map(el => animate(el, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 550, 350)),
      ...playUpdate(svg, 'client', 800),
    ],
  },
  'update-node': {
    width: 112,
    still: (
      <>
        {PEERS.map(({ x, y }) => (
          <g key={y}>
            <path d={`M41 28L${x} ${y}`} className="stroke-foreground-25" strokeWidth={1.5} />
            <path
              data-part="link"
              d={`M41 28L${x} ${y}`}
              pathLength={1}
              strokeDasharray="1 1"
              className="stroke-success"
              strokeWidth={1.5}
            />
            <circle cx={x} cy={y} r={5} className="fill-surface" />
            <circle cx={x} cy={y} r={5} className="fill-success-20 stroke-success" strokeWidth={1.5} />
          </g>
        ))}
        <Updated x={1} part="node">
          {SERVER}
        </Updated>
      </>
    ),
    // The node updates and goes on talking to the others
    play: svg => [
      ...playUpdate(svg, 'node', 0),
      ...parts(svg, 'link').map((el, i) =>
        animate(el, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 600 + i * 80, 450)
      ),
    ],
  },
  'goes-on': {
    width: 112,
    still: (
      <>
        <path d="M37 28H53" className="stroke-foreground-25" strokeWidth={1.5} strokeDasharray="3 3" />
        <rect x={1} y={15} width={36} height={26} rx={5} className="fill-foreground" />
        <path d="M1 22h36" className="stroke-surface" strokeWidth={1.5} />
        <circle cx={29.5} cy={31.5} r={2.6} className="fill-surface" />
        <rect
          x={54}
          y={16}
          width={24}
          height={24}
          rx={4}
          className="fill-success-20 stroke-success"
          strokeWidth={1.5}
        />
        <path data-part="next" d="M78 28h9" className="stroke-foreground-25" strokeWidth={2} />
        <rect
          data-part="next"
          x={87}
          y={16}
          width={24}
          height={24}
          rx={4}
          className="fill-success-20 stroke-success"
          strokeWidth={1.5}
        />
        <g transform="translate(66 28)">
          <circle data-part="payment" r={4} className="fill-success" />
        </g>
      </>
    ),
    // A payment leaves the wallet for a block and the next one follows, as on any other day
    play: svg => [
      ...parts(svg, 'payment').map(el =>
        animate(el, [{ transform: 'translateX(-37px)' }, { transform: 'none' }], 150, 900)
      ),
      ...parts(svg, 'next').map(el => animate(el, [{ opacity: 0 }, { opacity: 1 }], 1000, 400)),
    ],
  },
};

/**
 * Words beside or under a picture, which moves once when it comes into view, `delay` ms after it does, and again when
 * the item is pointed at or tapped
 */
export function ReleasePicture({
  picture,
  delay = 0,
  className,
  pictureClassName,
  children,
}: {
  picture: ReleasePictureName;
  delay?: number;
  className?: string;
  pictureClassName?: string;
  children: ReactNode;
}): JSX.Element {
  const svgRef = useRef<SVGSVGElement>(null);
  const playingRef = useRef<Animation[]>([]);
  const start = useCallback(
    (after = 0): void => {
      const svg = svgRef.current;
      if (!svg || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      if (playingRef.current.some(animation => animation.playState !== 'finished')) return;
      playingRef.current = PICTURES[picture].play(svg);
      for (const { effect } of playingRef.current) {
        if (effect && after > 0) effect.updateTiming({ delay: Number(effect.getTiming().delay) + after });
      }
    },
    [picture]
  );
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        start(delay);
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
  }, [start, delay]);
  return (
    <li onPointerEnter={() => start()} className={className}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${PICTURES[picture].width ?? 160} 56`}
        preserveAspectRatio="xMinYMid"
        aria-hidden
        className={clsx('shrink-0 overflow-visible', pictureClassName)}
      >
        {PICTURES[picture].still}
      </svg>
      {children}
    </li>
  );
}
