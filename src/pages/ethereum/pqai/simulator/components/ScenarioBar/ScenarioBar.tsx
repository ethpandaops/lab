import { useEffect, useRef, useState, type JSX } from 'react';
import clsx from 'clsx';
import { AdjustmentsHorizontalIcon, ArrowUturnLeftIcon } from '@heroicons/react/24/outline';

import { IconButton } from '@/pages/ethereum/pqai/simulator/components/IconButton';
import { ForkDate, MergeSlider, OthersSlider, Presets } from '@/pages/ethereum/pqai/simulator/components/MainControls';
import { changedCount, isDefault } from '@/pages/ethereum/pqai/simulator/utils/scenario';

import type { ScenarioBarProps } from './ScenarioBar.types';

const DIVIDER = <span aria-hidden className="h-4 w-px shrink-0 bg-border" />;

/**
 * The scenario in one line on a laptop: a preset, the two sliders it sets, the date and the rest. It stays on screen,
 * and once the page scrolls under it it slims to a strip, so a reader always sees which scenario the numbers are of. Its
 * own height never changes, so nothing under it moves.
 */
export function ScenarioBar({
  scenario,
  snapshotDay,
  disabled,
  onChange,
  onReset,
  open,
  onOpen,
  children,
}: ScenarioBarProps): JSX.Element {
  const topRef = useRef<HTMLDivElement>(null);
  const [slim, setSlim] = useState(false);
  useEffect(() => {
    const top = topRef.current;
    if (!top) return;
    const observer = new IntersectionObserver(([entry]) => setSlim(!!entry && !entry.isIntersecting), {
      rootMargin: '-48px 0px 0px',
    });
    observer.observe(top);
    return () => observer.disconnect();
  }, []);
  const changed = changedCount(scenario);

  return (
    <>
      <div ref={topRef} aria-hidden className="-mb-3 h-px" />
      <div className="pointer-events-none sticky top-12 z-10 h-21 xl:h-12">
        <div
          data-slim={slim || undefined}
          className={clsx(
            'group/bar pointer-events-auto relative bg-surface outline -outline-offset-1 outline-border transition-all duration-200 motion-reduce:transition-none',
            slim ? 'rounded-b-sm' : 'rounded-sm'
          )}
        >
          <fieldset
            disabled={disabled}
            className={clsx(
              'flex min-w-0 flex-wrap items-center gap-x-3 px-2 transition-all duration-200 motion-reduce:transition-none xl:flex-nowrap',
              slim ? 'h-19 xl:h-9' : 'h-21 xl:h-12'
            )}
          >
            <span className="flex w-36 shrink-0">
              <Presets scenario={scenario} inRow onChange={onChange} />
            </span>
            {DIVIDER}
            <div className="flex min-w-0 items-center gap-5 px-2 max-xl:order-last max-xl:basis-full xl:flex-1 xl:px-0">
              <MergeSlider scenario={scenario} inRow onChange={onChange} />
              <OthersSlider scenario={scenario} inRow onChange={onChange} />
            </div>
            <span aria-hidden className="h-4 w-px shrink-0 bg-border max-xl:hidden" />
            <ForkDate scenario={scenario} snapshotDay={snapshotDay} inRow onChange={onChange} />
            <div className="-ml-2 flex items-center max-xl:ml-auto">
              <span className={clsx('flex transition-opacity', isDefault(scenario) && 'invisible opacity-0')}>
                <IconButton label="Reset" onClick={onReset}>
                  <ArrowUturnLeftIcon className="size-4" />
                </IconButton>
              </span>
              <IconButton
                label={changed > 0 ? `Advanced, ${changed} changed` : 'Advanced'}
                expanded={open}
                onClick={() => onOpen(!open)}
              >
                <AdjustmentsHorizontalIcon className="size-5" />
                {changed > 0 && (
                  <span aria-hidden className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-primary" />
                )}
              </IconButton>
            </div>
          </fieldset>
          {children}
        </div>
      </div>
    </>
  );
}
