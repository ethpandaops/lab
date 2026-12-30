import type { JSX, ReactNode } from 'react';
import clsx from 'clsx';
import { usePlayInView } from '@/pages/ethereum/forks/hooks/usePlayInView';
import type { RequiredRelease } from '@/pages/ethereum/forks/utils/required-releases';

const EASE = 'cubic-bezier(0.4, 0, 0.2, 1)';
/** One stretch of a line after the other, from left to right */
const STRETCH_MS = 500;

/** Draws the lines from left to right, each part when its `data-stretch` comes up */
const draw = (element: HTMLDivElement, delay: number): Animation[] =>
  [...element.querySelectorAll<HTMLElement>('[data-stretch]')].map(part =>
    part.animate([{ clipPath: 'inset(-8px 100% -8px -8px)' }, { clipPath: 'inset(-8px)' }], {
      delay: delay + Number(part.dataset.stretch) * STRETCH_MS,
      duration: STRETCH_MS,
      easing: EASE,
      fill: 'backwards',
    })
  );

const LINE = 'absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-success';
const DOT = 'absolute top-1/2 left-0 size-2.5 -translate-1/2 rounded-full';

/** A label with its line beside it, every line starting at the same place */
function Row({ label, className, children }: { label?: string; className?: string; children: ReactNode }): JSX.Element {
  return (
    <div className="flex gap-x-3 max-sm:flex-col">
      <span className="w-31 shrink-0 whitespace-nowrap">{label}</span>
      <div className={clsx('relative min-w-0 sm:flex-1', className ?? 'h-5')}>{children}</div>
    </div>
  );
}

/** Words that break a line in its middle */
function OnLine({ children }: { children: ReactNode }): JSX.Element {
  return (
    <span className="absolute top-1/2 left-1/2 -translate-1/2 bg-surface px-2 text-xs/5 whitespace-nowrap text-foreground">
      {children}
    </span>
  );
}

/** Two rules over time, as lines: one runs on, and the other stops from the activation until an upgrade */
export function PauseTimeline({
  goesOn,
  pauses,
  until,
  from,
}: NonNullable<RequiredRelease['pause']> & {
  /** The UTC day it activates */
  from: string;
}): JSX.Element {
  const { ref, play } = usePlayInView(draw, 300);
  return (
    <div ref={ref} onPointerEnter={play} className="flex flex-col gap-1.5 text-sm/5 text-foreground">
      <Row label={goesOn.rule}>
        <div data-stretch={0} className={clsx(LINE, 'inset-x-0')} />
        <OnLine>{goesOn.state}</OnLine>
      </Row>
      <Row label={pauses.rule}>
        <div data-stretch={0} className={clsx(LINE, 'left-0 w-1/5')} />
        <div data-stretch={1} className="absolute inset-y-0 left-1/5 w-3/5">
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 border-t-2 border-dashed border-foreground-40" />
          <span className={clsx(DOT, 'bg-foreground')} />
        </div>
        <div data-stretch={2} className="absolute inset-y-0 left-4/5 w-1/5">
          <div className={clsx(LINE, 'inset-x-0')} />
          <span className={clsx(DOT, 'bg-success')} />
        </div>
        <OnLine>{pauses.state}</OnLine>
      </Row>
      <Row className="h-5 text-xs/5 whitespace-nowrap text-foreground-70 max-2xl:h-10">
        <span className="absolute left-1/5 -translate-x-1/2 font-semibold text-foreground">
          <span className="sr-only">from </span>
          {from} UTC
        </span>
        <span className="absolute left-4/5 -translate-x-1/2 text-center">
          <span className="sr-only">until </span>
          <span className="font-semibold text-foreground">{until.name}</span>
          <br className="2xl:hidden" />
          <span className="max-2xl:hidden">, </span>
          {until.when}
        </span>
      </Row>
    </div>
  );
}
