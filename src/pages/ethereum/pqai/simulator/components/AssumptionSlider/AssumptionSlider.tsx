import { useId, type JSX } from 'react';
import clsx from 'clsx';
import type { AssumptionSliderProps } from './AssumptionSlider.types';

/**
 * A slider with its value beside the label, a filled track and a tick at the default. The native range input keeps
 * arrow, Page Up/Down, Home and End keys, and its touch area is 28px high.
 */
export function AssumptionSlider({
  label,
  value,
  valueText,
  max,
  step,
  defaultValue,
  onChange,
  disabled,
}: AssumptionSliderProps): JSX.Element {
  const id = useId();
  const at = (v: number): number => v / max;
  // The thumb is 16px wide, so its centre runs from 8px to 100% - 8px
  const position = (v: number): string => `calc(${at(v) * 100}% + ${(0.5 - at(v)) * 16}px)`;

  return (
    <div className={clsx('flex flex-col', disabled && 'opacity-50')}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm text-foreground">
          {label}
        </label>
        <output htmlFor={id} className="text-sm font-semibold whitespace-nowrap text-foreground tabular-nums">
          {valueText}
        </output>
      </div>
      <div className="relative h-7">
        <span className="absolute inset-x-0 top-3 h-1 rounded-full bg-border" />
        <span className="absolute top-3 left-0 h-1 rounded-full bg-primary" style={{ width: position(value) }} />
        <span
          aria-hidden
          className="absolute top-2 h-3 w-0.5 -translate-x-1/2 rounded-full bg-muted-50"
          style={{ left: position(defaultValue) }}
        />
        <input
          id={id}
          type="range"
          min={0}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          aria-valuetext={valueText}
          onChange={event => onChange(Number(event.target.value))}
          className={clsx(
            'absolute inset-0 size-full cursor-pointer appearance-none bg-transparent focus:outline-hidden disabled:cursor-not-allowed',
            '[&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-surface [&::-webkit-slider-thumb]:bg-primary',
            '[&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-surface [&::-moz-range-thumb]:bg-primary',
            'focus-visible:[&::-webkit-slider-thumb]:outline-2 focus-visible:[&::-webkit-slider-thumb]:outline-offset-1 focus-visible:[&::-webkit-slider-thumb]:outline-primary',
            'focus-visible:[&::-moz-range-thumb]:outline-2 focus-visible:[&::-moz-range-thumb]:outline-offset-1 focus-visible:[&::-moz-range-thumb]:outline-primary'
          )}
        />
      </div>
    </div>
  );
}
