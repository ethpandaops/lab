import type { JSX } from 'react';
import clsx from 'clsx';
import { type DeadlineMarker, msToPercent } from './SlotProgressTimeline.utils';

interface TimelineGridProps {
  labelWidth: number;
  /** End of the highlighted block window: the attestation deadline */
  blockWindowMs: number;
  deadlines: DeadlineMarker[];
}

/**
 * Background grid lines showing time intervals and the slot's deadlines.
 */
export function TimelineGrid({ labelWidth, blockWindowMs, deadlines }: TimelineGridProps): JSX.Element {
  const gridSeconds = [0, 2, 4, 6, 8, 10, 12].filter(sec => !deadlines.some(deadline => deadline.ms === sec * 1000));

  return (
    <div className="pointer-events-none absolute inset-0 right-20" style={{ left: labelWidth }}>
      {gridSeconds.map(sec => (
        <div
          key={sec}
          className="absolute top-0 h-full border-l border-border-50"
          style={{ left: `${(sec / 12) * 100}%` }}
        />
      ))}
      <div className="absolute top-0 left-0 h-full bg-success-5" style={{ width: `${msToPercent(blockWindowMs)}%` }} />
      {deadlines.map(deadline => (
        <div
          key={deadline.label}
          className={clsx('absolute top-0 h-full w-px', deadline.className)}
          style={{ left: `${msToPercent(deadline.ms)}%` }}
        />
      ))}
    </div>
  );
}
