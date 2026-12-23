import type { ReactNode } from 'react';

export interface AssumptionSliderProps {
  label: string;
  /** A rule about this setting, one click away */
  hint?: string;
  /** A small picture of what the setting does, in step with its value */
  glyph?: ReactNode;
  value: number;
  /** The value as people read it, such as "10 of 20" */
  valueText: string;
  /** The same in a few characters, for a row */
  shortText?: string;
  /** Whether label, track and value share one line */
  inRow?: boolean;
  min?: number;
  max: number;
  step: number;
  /** Marked on the track, so a reader can find the way back */
  defaultValue?: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}
