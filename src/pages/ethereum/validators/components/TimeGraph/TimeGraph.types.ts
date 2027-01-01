import type { JSX, ReactNode } from 'react';

import type { GraphSize } from '@/pages/ethereum/validators/hooks/useGraphSize';

interface TimeScale {
  /** Pixels from the left for a time in unix seconds */
  x: (time: number) => number;
  /** The bottom of the plot, above the time labels */
  bottom: number;
  isPhone: boolean;
}

export interface TimeGraphProps extends GraphSize {
  label: string;
  height: number;
  /** Unix seconds the time axis starts and ends at */
  from: number;
  to: number;
  /** Whether the axis is a clock, not a calendar */
  isDay: boolean;
  /** The newest time there is a label for, in unix seconds, and that label */
  end: number;
  endLabel: string;
  /** The latest time that can be read */
  lastReadable: number;
  /** Seconds an arrow key moves */
  step: number;
  /** Where the line marking a picked time goes, such as the middle of its column. The time itself by default */
  markAt?: (time: number) => number;
  /** What the graph says at a time, for a screen reader */
  describe: (time: number) => string;
  /** The same for the tooltip */
  tooltip: (time: number) => ReactNode;
  children: (scale: TimeScale) => JSX.Element;
}

export interface StripesProps {
  x: number;
  y: number;
  width: number;
  height: number;
}
