import { useEffect, useRef, useState, type JSX } from 'react';
import { XMarkIcon } from '@heroicons/react/20/solid';
import clsx from 'clsx';

import { Button } from '@/components/Elements/Button';

import { formatCompact, formatDayLabel } from '@/pages/ethereum/validators/utils/overview';

import { StepPicture } from './StepPicture';
import type { HowItWorksProps } from './HowItWorks.types';

/**
 * What a run does, as five pictures with the current settings under them. It opens over the
 * bottom of the screen, as cards to swipe on a phone, so the chart never moves.
 */
export function HowItWorks({
  id,
  validators,
  forkDay,
  largest,
  rest,
  coreSize,
  runs,
  unknown,
  one,
  onClose,
}: HowItWorksProps): JSX.Element {
  const steps = [
    { key: 'today', title: 'Today', text: `${formatCompact(validators.today, 0)} validators` },
    {
      key: 'fork',
      title: 'Until the fork',
      text: `About ${formatCompact(validators.fork, 0)} left on ${formatDayLabel(forkDay)}`,
      fact: 'Each run repeats what stakers in the same position did before, then strays as far as the model did on past days.',
    },
    {
      key: 'merge',
      title: 'Some merge at the fork',
      text: `${largest}, ${rest}`,
      fact: 'Validators without a new key leave.',
    },
    {
      key: 'core',
      title: 'Largest fill the core',
      text: `${coreSize.toLocaleString('en-US')} seats, and only their votes count`,
      fact: `${unknown} counts in the total, never as one ${one}.`,
    },
    {
      key: 'repeat',
      title: 'Repeat',
      text: `${runs.toLocaleString('en-US')} runs with new merges, a ring each`,
      fact: 'Similar runs sit together, smoothed a little. How far they spread is tested on past days up to the fork. Who merges at it is a guess nothing has tested.',
    },
  ] as const;
  const cardsRef = useRef<HTMLOListElement>(null);
  const [card, setCard] = useState(0);
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const last = card === steps.length - 1;
  const next = (): void => {
    if (last) onClose();
    else
      cardsRef.current?.children[card + 1]?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' });
  };
  const onScroll = (): void => {
    const cards = cardsRef.current;
    if (!cards) return;
    const each = (cards.scrollWidth - cards.clientWidth) / (steps.length - 1);
    if (each > 0) setCard(Math.round(cards.scrollLeft / each));
  };
  return (
    <section
      id={id}
      aria-label="How this works"
      className="rounded-sm bg-surface outline -outline-offset-1 outline-border max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-40 max-md:rounded-b-none max-md:transition-transform max-md:duration-300 max-md:motion-reduce:transition-none md:sticky md:bottom-4 md:z-40 max-md:starting:translate-y-full"
    >
      <h2 className="px-4 pt-3 text-sm/6 font-semibold text-foreground md:px-5">How this works</h2>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute top-0.5 right-0.5 rounded-sm p-3 text-muted transition-colors hover:bg-muted-10 hover:text-foreground focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary"
      >
        <XMarkIcon className="size-5" />
      </button>
      <ol
        ref={cardsRef}
        onScroll={onScroll}
        className="grid gap-x-6 gap-y-4 max-md:snap-x max-md:snap-mandatory max-md:scroll-px-4 max-md:scrollbar-none max-md:auto-cols-peek max-md:grid-flow-col max-md:gap-3 max-md:overflow-x-auto max-md:overscroll-x-contain max-md:px-4 max-md:py-3 md:grid-cols-5 md:p-5 md:pt-3"
      >
        {steps.map(s => (
          <li
            key={s.key}
            className="flex items-center gap-4 max-md:min-h-28 max-md:snap-start max-md:rounded-sm max-md:bg-muted-10 max-md:p-4 md:flex-col md:items-start md:gap-2"
          >
            <StepPicture step={s.key} />
            <div>
              <h3 className="text-sm/5 font-semibold text-foreground">{s.title}</h3>
              <p className="text-xs/5 text-muted tabular-nums">{s.text}</p>
              {'fact' in s && <p className="mt-1 text-xs/5 text-foreground">{s.fact}</p>}
            </div>
          </li>
        ))}
      </ol>
      <div className="flex items-center justify-between px-4 pb-3 md:hidden">
        <span className="flex gap-1.5" aria-hidden>
          {steps.map((s, i) => (
            <span
              key={s.key}
              className={clsx('h-1.5 rounded-full transition-all', i === card ? 'w-4 bg-primary' : 'w-1.5 bg-muted-30')}
            />
          ))}
        </span>
        <Button variant="secondary" size="lg" onClick={next}>
          {last ? 'Done' : 'Next'}
        </Button>
      </div>
    </section>
  );
}
