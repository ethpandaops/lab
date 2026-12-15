import type { ReactNode } from 'react';

export interface ForkDatePickerProps {
  /** The latest day recorded, which "Today" stands for and the earliest day a fork can be picked */
  latestDay: string;
  /** The picked fork date, or null for the latest day */
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
  /** Controls beside the date, such as the pace a later date projects at */
  children?: ReactNode;
}
