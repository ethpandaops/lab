import { useCallback, type JSX, type ReactNode } from 'react';
import clsx from 'clsx';
import { usePlayInView } from '@/pages/ethereum/forks/hooks/usePlayInView';
import type { ReleasePictureName } from '@/pages/ethereum/forks/utils/required-releases';

type Play = (svg: SVGSVGElement) => Animation[];

const EASE = 'cubic-bezier(0.2, 0, 0, 1)';
/** The nodes that one talks to */
const PEERS = [
  { x: 86, y: 8 },
  { x: 104, y: 28 },
  { x: 86, y: 48 },
];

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
const PICTURES: Record<ReleasePictureName, { still: JSX.Element; play: Play }> = {
  'update-both': {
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
 * Words beside a picture, which moves once when it comes into view, `delay` ms after it does, and again when the item is
 * pointed at or tapped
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
  const { still, play } = PICTURES[picture];
  const animatePicture = useCallback(
    (svg: SVGSVGElement, after: number): Animation[] => {
      const animations = play(svg);
      for (const { effect } of animations) {
        effect?.updateTiming({ delay: Number(effect.getTiming().delay) + after });
      }
      return animations;
    },
    [play]
  );
  const { ref, play: replay } = usePlayInView(animatePicture, delay);
  return (
    <li onPointerEnter={replay} className={className}>
      <svg ref={ref} viewBox="0 0 112 56" aria-hidden className={clsx('shrink-0 overflow-visible', pictureClassName)}>
        {still}
      </svg>
      {children}
    </li>
  );
}
