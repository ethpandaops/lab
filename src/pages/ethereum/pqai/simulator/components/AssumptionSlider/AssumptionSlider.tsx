import { useId, type JSX } from 'react';
import clsx from 'clsx';
import { Hint } from '@/pages/ethereum/pqai/simulator/components/Hint';

import type { AssumptionSliderProps } from './AssumptionSlider.types';

/** The thumb, which grows a halo while it is pointed at and a wider one while it is held */
const THUMB = clsx(
  '[&::-webkit-slider-thumb]:size-slider-thumb [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-surface [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:outline-0 [&::-webkit-slider-thumb]:outline-primary-25 [&::-webkit-slider-thumb]:transition-all',
  '[&::-moz-range-thumb]:size-slider-thumb [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-surface [&::-moz-range-thumb]:bg-primary [&::-moz-range-thumb]:outline-0 [&::-moz-range-thumb]:outline-primary-25 [&::-moz-range-thumb]:transition-all',
  'hover:[&::-webkit-slider-thumb]:outline-4 active:[&::-webkit-slider-thumb]:outline-8 hover:[&::-moz-range-thumb]:outline-4 active:[&::-moz-range-thumb]:outline-8',
  'focus-visible:[&::-webkit-slider-thumb]:outline-2 focus-visible:[&::-webkit-slider-thumb]:outline-offset-1 focus-visible:[&::-webkit-slider-thumb]:outline-primary',
  'focus-visible:[&::-moz-range-thumb]:outline-2 focus-visible:[&::-moz-range-thumb]:outline-offset-1 focus-visible:[&::-moz-range-thumb]:outline-primary'
);
/** Once the bar has shrunk to a strip, sliders are only a line until someone points at it or tabs into it */
const STRIP = clsx(
  'group-[[data-slim]:not(:hover,:focus-within)]/bar:[&::-webkit-slider-thumb]:scale-0',
  'group-[[data-slim]:not(:hover,:focus-within)]/bar:[&::-moz-range-thumb]:scale-0'
);

/**
 * A slider with its value, a filled track and a tick at the default: stacked under its label, or all on one line in a
 * row of controls. The native range input keeps arrow, Page Up/Down, Home and End keys, and its touch area is 28px high,
 * or 40px on a phone.
 */
export function AssumptionSlider({
  label,
  hint,
  glyph,
  value,
  valueText,
  shortText,
  inRow = false,
  min = 0,
  max,
  step,
  defaultValue,
  onChange,
  disabled,
}: AssumptionSliderProps): JSX.Element {
  const id = useId();
  const at = (v: number): number => (v - min) / (max - min);
  // The thumb's centre stops half its width short of either end
  const position = (v: number): string => `calc(${at(v) * 100}% + ${0.5 - at(v)} * var(--slider-thumb))`;
  const track = (
    <div className="relative flex h-7 min-w-0 flex-1 items-center slider-thumb-4 max-lg:h-10 max-lg:slider-thumb-6">
      <span className="absolute inset-x-0 h-0.5 rounded-full bg-border" />
      <span className="absolute left-0 h-0.5 rounded-full bg-primary" style={{ width: position(value) }} />
      {defaultValue !== undefined && (
        <span
          aria-hidden
          className="absolute h-2 w-px -translate-x-1/2 bg-muted-50"
          style={{ left: position(defaultValue) }}
        />
      )}
      <input
        id={id}
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={valueText}
        onChange={event => onChange(Number(event.target.value))}
        className={clsx(
          'absolute inset-0 size-full cursor-grab appearance-none bg-transparent focus:outline-hidden active:cursor-grabbing disabled:cursor-not-allowed',
          THUMB,
          inRow && STRIP
        )}
      />
    </div>
  );
  if (inRow) {
    // Room for the longest value, so the track keeps its length while the value changes
    const widest = String(max).length + (shortText?.replace(/\d/g, '').length ?? 0) + 0.5;
    return (
      <div className={clsx('flex min-w-0 flex-auto items-center gap-2.5 text-sm', disabled && 'opacity-50')}>
        {glyph}
        <Hint about={label} label={label}>
          {hint}
        </Hint>
        {track}
        <output
          htmlFor={id}
          className="shrink-0 font-semibold text-foreground tabular-nums"
          style={{ width: `${widest}ch` }}
        >
          {shortText ?? valueText}
        </output>
      </div>
    );
  }
  return (
    <div className={clsx('flex flex-col', disabled && 'opacity-50')}>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="flex min-w-0 items-center gap-2">
          {glyph}
          <label htmlFor={id} className="text-foreground">
            {label}
          </label>
          {hint && <Hint about={label}>{hint}</Hint>}
        </span>
        <output htmlFor={id} className="font-semibold whitespace-nowrap text-foreground tabular-nums">
          {valueText}
        </output>
      </div>
      <div className="flex">{track}</div>
    </div>
  );
}
