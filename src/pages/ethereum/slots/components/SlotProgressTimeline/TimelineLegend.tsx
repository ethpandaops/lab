import type { JSX } from 'react';
import clsx from 'clsx';
import type { DeadlineMarker } from './SlotProgressTimeline.utils';

interface TimelineLegendProps {
  deadlines: DeadlineMarker[];
}

/**
 * Legend showing the meaning of colors in the timeline, and the slot's deadlines.
 */
export function TimelineLegend({ deadlines }: TimelineLegendProps): JSX.Element {
  return (
    <div className="mt-4 flex flex-wrap gap-4 border-t border-border pt-4 text-xs">
      <div className="flex items-center gap-2">
        <div className="size-3 rounded-xs bg-data-pink" />
        <span className="text-muted">MEV Builders</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="size-3 rounded-xs bg-data-blue" />
        <span className="text-muted">Block Propagation</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="size-3 rounded-xs bg-data-teal" />
        <span className="text-muted">Internal</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="size-3 rounded-xs bg-data-violet" />
        <span className="text-muted">Individual</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="size-3 rounded-xs bg-data-indigo" />
        <span className="text-muted">EIP7870 Execution</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="size-3 rounded-xs bg-data-purple" />
        <span className="text-muted">Data Availability</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="size-3 rounded-xs bg-data-emerald" />
        <span className="text-muted">Attestations</span>
      </div>
      <div className="ml-auto flex flex-wrap gap-4">
        {deadlines.map(deadline => (
          <div key={deadline.label} className="flex items-center gap-2">
            <div className={clsx('h-4 w-px', deadline.className)} />
            <span className="text-muted">
              {deadline.label} ({deadline.ms / 1000}s)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
