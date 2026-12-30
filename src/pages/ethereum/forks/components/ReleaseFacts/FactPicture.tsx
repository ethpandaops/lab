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
        <path data-part="line" d="M98 10v36" className="stroke-foreground" strokeWidth={1.5} strokeDasharray="3 3" />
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
    // Comes in towards the chain, bounces off the line, and is marked
    play: svg => [
      ...parts(svg, 'bad').map(el =>
        animate(
          el,
          [
            { transform: 'translateX(44px)', opacity: 0 },
            { transform: 'translateX(20px)', opacity: 1, offset: 0.25, easing: 'ease-in' },
            { transform: 'translateX(-13px)', offset: 0.5, easing: 'ease-out' },
            { transform: 'translateX(12px)', offset: 0.75, easing: 'ease-in-out' },
            { transform: 'translateX(0)' },
          ],
          100,
          1300
        )
      ),
      ...parts(svg, 'line').map(el =>
        animate(
          el,
          [
            { transform: 'none' },
            { transform: 'translateX(-4px)', offset: 0.25 },
            { transform: 'translateX(2px)', offset: 0.6 },
            { transform: 'none' },
          ],
          750,
          350
        )
      ),
      ...parts(svg, 'x').map(el =>
        animate(
          el,
          [{ transform: 'scale(0)' }, { transform: 'scale(1.35)', offset: 0.6 }, { transform: 'scale(1)' }],
          1150,
          320
        )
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
          <g data-part="shield">
            <rect data-part="wall" x={-2.5} y={-26} width={5} height={52} rx={2.5} className="fill-foreground" />
          </g>
        </g>
        {VALIDATORS.map(d => (
          <g key={`${d.x}-${d.y}`} transform={`translate(${d.x} ${d.y})`}>
            <circle data-part="validator" r={3.6} className="fill-success" />
          </g>
        ))}
      </>
    ),
    // The proof fires, the wall takes the hit, and the validators behind it stay as they are
    play: svg => [
      ...parts(svg, 'wall').map(el => animate(el, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], 0, 350)),
      ...parts(svg, 'ray').map((el, i) =>
        animate(el, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 450 + i * 50, 380)
      ),
      ...parts(svg, 'shield').map(el =>
        animate(
          el,
          [{ transform: 'none' }, { transform: 'translateX(4px)', offset: 0.3 }, { transform: 'none' }],
          780,
          420
        )
      ),
      ...parts(svg, 'validator').map((el, i) =>
        animate(
          el,
          [{ transform: 'none' }, { transform: 'scale(1.3)', offset: 0.4 }, { transform: 'none' }],
          950 + (i % 5) * 60,
          360
        )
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
      ...parts(svg, 'pause').map(el =>
        animate(
          el,
          [
            { opacity: 0, transform: 'scale(0.3)' },
            { opacity: 1, transform: 'scale(1.3)', offset: 0.6 },
            { opacity: 1, transform: 'none' },
          ],
          600,
          380
        )
      ),
      ...parts(svg, 'after').map(el =>
        animate(el, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], 1150, 500)
      ),
    ],
  },
};

/** A fact beside its picture, which moves once when it comes into view and again when the fact is pointed at or tapped */
export function Fact({ picture, text }: { picture: FactPictureName; text: string }): JSX.Element {
  const svgRef = useRef<SVGSVGElement>(null);
  const playingRef = useRef<Animation[]>([]);
  const start = useCallback((): void => {
    const svg = svgRef.current;
    if (!svg || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (playingRef.current.some(animation => animation.playState !== 'finished')) return;
    playingRef.current = PICTURES[picture].play(svg);
  }, [picture]);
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
    <li onPointerEnter={start} className="flex items-center gap-3 text-sm/5 text-foreground">
      <svg ref={svgRef} viewBox="0 0 160 56" aria-hidden className="h-8 w-23 shrink-0 overflow-visible">
        {PICTURES[picture].still}
      </svg>
      {text}
    </li>
  );
}
