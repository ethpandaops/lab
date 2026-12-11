import type { JSX, ReactNode } from 'react';

import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import type { GlamsterdamGrain } from '@/utils/glamsterdam';
import { GLAMSTERDAM_GRAIN_OPTIONS } from '@/utils/glamsterdam-search';

export interface GlamsterdamControlsProps<W extends string> {
  windowOptions: readonly { value: W; label: ReactNode; disabled?: boolean }[];
  window: W;
  onWindow: (window: W) => void;
  grain: GlamsterdamGrain;
  /** Whether the window can chart hours; the interval control shows only then */
  hourly: boolean;
  /** Offer hours only, as for a fork week whose fork day isn't over */
  hoursOnly?: boolean;
  onGrain: (grain: GlamsterdamGrain) => void;
  className?: string;
}

/** A Glamsterdam page's range control, and beside it the Daily / Hourly interval where the range can chart hours */
export function GlamsterdamControls<W extends string>({
  windowOptions,
  window,
  onWindow,
  grain,
  hourly,
  hoursOnly = false,
  onGrain,
  className,
}: GlamsterdamControlsProps<W>): JSX.Element {
  return (
    <div className={`flex flex-wrap gap-3 ${className ?? ''}`}>
      <SegmentedControl options={windowOptions} value={window} onChange={onWindow} ariaLabel="Time range" />
      {hourly && (
        <SegmentedControl
          options={GLAMSTERDAM_GRAIN_OPTIONS.map(option => ({
            ...option,
            disabled: hoursOnly && option.value === 'day',
          }))}
          value={grain}
          onChange={onGrain}
          ariaLabel="Interval"
        />
      )}
    </div>
  );
}
