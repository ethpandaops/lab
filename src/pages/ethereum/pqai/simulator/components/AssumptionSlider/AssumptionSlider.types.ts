export interface AssumptionSliderProps {
  label: string;
  value: number;
  /** The value as people read it, such as "10 of 20" */
  valueText: string;
  max: number;
  step: number;
  /** Marked on the track, so a reader can find the way back */
  defaultValue: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}
