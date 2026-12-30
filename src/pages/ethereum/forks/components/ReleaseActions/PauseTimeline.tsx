import type { JSX } from 'react';
import clsx from 'clsx';
import { usePlayInView } from '@/pages/ethereum/forks/hooks/usePlayInView';
import type { RequiredRelease } from '@/pages/ethereum/forks/utils/required-releases';

const EASE = 'cubic-bezier(0.4, 0, 0.2, 1)';
/** One stretch of a line after the other, from left to right */
const STRETCH_MS = 500;

/** Draws the line from left to right, each part when its `data-stretch` comes up */
const draw = (element: HTMLDivElement, delay: number): Animation[] =>
  [...element.querySelectorAll<HTMLElement>('[data-stretch]')].map(part =>
    part.animate([{ clipPath: 'inset(-8px 100% -8px -8px)' }, { clipPath: 'inset(-8px)' }], {
      delay: delay + Number(part.dataset.stretch) * STRETCH_MS,
      duration: STRETCH_MS,
      easing: EASE,
      fill: 'backwards',
    })
  );

const LINE = 'absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-success';
const DOT = 'absolute top-1/2 left-0 size-2.5 -translate-1/2 rounded-full';

/** A rule over time as a line, which breaks from the activation until an upgrade */
export function PauseTimeline({
  rule,
  until,
  from,
}: NonNullable<RequiredRelease['pause']> & {
  /** The UTC day it activates */
  from: string;
}): JSX.Element {
  const { ref, play } = usePlayInView(draw, 300);
  return (
    <div ref={ref} onPointerEnter={play} className="text-sm/5 text-foreground">
      <p className="font-semibold">{rule}</p>
      <div className="relative mt-2 grid h-10 grid-cols-4 text-center text-xs/5">
        <div data-stretch={0} className="relative">
          On
          <div className={clsx(LINE, 'mt-2')} />
        </div>
        <div data-stretch={1} className="relative col-span-2 font-semibold">
          Paused
          <div className="absolute inset-x-0 top-1/2 mt-2 -translate-y-1/2 border-t-2 border-dashed border-foreground-40" />
          <span className={clsx(DOT, 'mt-2 bg-foreground')} />
        </div>
        <div data-stretch={2} className="relative">
          Back on
          <div className={clsx(LINE, 'mt-2')} />
          <span className={clsx(DOT, 'mt-2 bg-success')} />
        </div>
      </div>
      <div className="relative h-10 text-center text-xs/5 whitespace-nowrap">
        <span className="absolute left-1/4 -translate-x-1/2 font-semibold">
          <span className="sr-only">from </span>
          {from} UTC
        </span>
        <span className="absolute left-3/4 -translate-x-1/2">
          <span className="sr-only">until </span>
          <span className="font-semibold">{until.name}</span>
          <br />
          <span className="text-foreground-70">{until.when}</span>
        </span>
      </div>
    </div>
  );
}
