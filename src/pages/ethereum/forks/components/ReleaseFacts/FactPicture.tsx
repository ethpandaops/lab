import { useCallback, useEffect, useRef, type JSX } from 'react';
import type { FactPicture as FactPictureName } from '@/pages/ethereum/forks/utils/required-releases';

type Play = (svg: SVGSVGElement) => Animation[];

const EASE = 'cubic-bezier(0.2, 0, 0, 1)';
/** Left edges of the blocks on the chain the pictures draw */
const CHAIN = [2, 36, 70];
const VALIDATORS = Array.from({ length: 20 }, (_, i) => ({ x: 108 + (i % 5) * 11, y: 10 + Math.floor(i / 5) * 12 }));

const parts = (svg: SVGSVGElement, name: string): Element[] => [...svg.querySelectorAll(`[data-part="${name}"]`)];

/** Plays a part once. Each part ends where it rests, so a picture that never plays says the same */
const animate = (element: Element, frames: Keyframe[], delay: number, duration: number): Animation =>
  element.animate(frames, { delay, duration, easing: EASE, fill: 'backwards' });

/** Each picture at rest, whose moving parts carry a `data-part`, and how those parts play */
const PICTURES: Record<FactPictureName, { still: JSX.Element; play: Play }> = {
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
    play: svg => [
      ...parts(svg, 'bad').map(el =>
        animate(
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
        animate(el, [{ transform: 'scale(0)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }], 700, 300)
      ),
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
    play: svg => [
      ...parts(svg, 'ray').map((el, i) =>
        animate(el, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 100 + i * 60, 450)
      ),
      ...parts(svg, 'wall').map(el => animate(el, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], 0, 350)),
    ],
  },
  'off-for-a-while': {
    still: (
      <>
        <rect x={2} y={18} width={42} height={20} rx={4} className="fill-success" />
        <rect
          data-part="gap"
          x={49}
          y={18}
          width={58}
          height={20}
          rx={4}
          className="fill-none stroke-foreground-60"
          strokeWidth={1.5}
          strokeDasharray="4 3"
        />
        <path
          data-part="gap"
          d="M75 24v8m6 -8v8"
          className="stroke-foreground"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        <rect data-part="after" x={112} y={18} width={42} height={20} rx={4} className="fill-success" />
      </>
    ),
    play: svg => [
      ...parts(svg, 'gap').map(el => animate(el, [{ opacity: 0 }, { opacity: 1 }], 150, 400)),
      ...parts(svg, 'after').map(el =>
        animate(
          el,
          [
            { opacity: 0, transform: 'translateX(-8px)' },
            { opacity: 1, transform: 'none' },
          ],
          650,
          400
        )
      ),
    ],
  },
  'one-rule-off': {
    still: (
      <>
        <rect data-part="track" x={4} y={4} width={38} height={20} rx={10} className="fill-foreground-25" />
        <circle data-part="knob" cx={14} cy={14} r={7} className="fill-surface" />
        <rect x={52} y={11} width={64} height={6} rx={3} className="fill-foreground-15" />
        <rect x={4} y={32} width={38} height={20} rx={10} className="fill-success" />
        <circle cx={32} cy={42} r={7} className="fill-surface" />
        <rect x={52} y={39} width={84} height={6} rx={3} className="fill-success-40" />
      </>
    ),
    play: svg => [
      ...parts(svg, 'knob').map(el =>
        animate(el, [{ transform: 'translateX(18px)' }, { transform: 'translateX(0)' }], 400, 350)
      ),
      ...parts(svg, 'track').map(el =>
        animate(el, [{ fill: 'var(--color-success)' }, { fill: 'var(--color-foreground-25)' }], 400, 350)
      ),
    ],
  },
  'one-chain': {
    still: (
      <>
        {[0, 1, 2, 3].map(i => (
          <g key={i} data-part="follow">
            {i > 0 && <path d={`M${4 + i * 38 - 14} 28h14`} className="stroke-foreground-25" strokeWidth={2} />}
            <rect
              x={4 + i * 38}
              y={16}
              width={24}
              height={24}
              rx={4}
              className={i === 2 ? 'fill-foreground-12 stroke-foreground-60' : 'fill-success-20 stroke-success'}
              strokeWidth={1.5}
            />
          </g>
        ))}
      </>
    ),
    play: svg =>
      parts(svg, 'follow').map((el, i) =>
        animate(
          el,
          [
            { opacity: 0, transform: 'translateX(-10px)' },
            { opacity: 1, transform: 'none' },
          ],
          150 + i * 220,
          350
        )
      ),
  },
};

/**
 * A fact as a picture. It moves once when it comes into view and again when pointed at. With reduced motion on it stays
 * still.
 */
export function FactPicture({ name }: { name: FactPictureName }): JSX.Element {
  const svgRef = useRef<SVGSVGElement>(null);
  const playingRef = useRef<Animation[]>([]);
  const start = useCallback((): void => {
    const svg = svgRef.current;
    if (!svg || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (playingRef.current.some(animation => animation.playState !== 'finished')) return;
    playingRef.current = PICTURES[name].play(svg);
  }, [name]);
  useEffect(() => {
    const svg = svgRef.current;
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
      playingRef.current.forEach(animation => animation.cancel());
      playingRef.current = [];
    };
  }, [start]);
  return (
    <svg
      ref={svgRef}
      viewBox="0 0 160 56"
      aria-hidden
      onPointerEnter={start}
      className="h-9 w-26 shrink-0 overflow-visible xl:h-12 xl:w-34"
    >
      {PICTURES[name].still}
    </svg>
  );
}
