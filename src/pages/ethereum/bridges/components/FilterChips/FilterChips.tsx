import type { JSX } from 'react';
import { CheckIcon } from '@heroicons/react/16/solid';

import { FilterToggle } from '@/components/Forms/FilterBar';

import type { FilterChip, FilterChipsProps } from './FilterChips.types';

/** 44px tall on touch screens, the shared 32px control height from sm up */
const CHIP = 'h-11 shrink-0 sm:h-8';

/**
 * A Bridges filter as a row of chips: one that clears the selection, then one per option. A picked chip shows a check
 * as well as the selected colour. The row scrolls sideways on a phone instead of wrapping.
 */
export function FilterChips<T extends string>({
  label,
  allLabel,
  options,
  extraOptions = [],
  selected,
  onChange,
  multiple = false,
  disabled = false,
}: FilterChipsProps<T>): JSX.Element {
  const toggle = (value: T): void => {
    if (!multiple) return onChange(selected.includes(value) ? [] : [value]);
    onChange(selected.includes(value) ? selected.filter(item => item !== value) : [...selected, value]);
  };
  const chip = ({ value, label: chipLabel }: FilterChip<T>): JSX.Element => (
    <FilterToggle key={value} selected={selected.includes(value)} onClick={() => toggle(value)} className={CHIP}>
      {selected.includes(value) && <CheckIcon className="size-3.5" aria-hidden />}
      {chipLabel}
    </FilterToggle>
  );
  return (
    <fieldset className="min-w-0" disabled={disabled}>
      <legend className="mb-1.5 text-sm/6 font-medium text-foreground">{label}</legend>
      <div className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible">
        <FilterToggle selected={selected.length === 0} onClick={() => onChange([])} className={CHIP}>
          {selected.length === 0 && <CheckIcon className="size-3.5" aria-hidden />}
          {allLabel}
        </FilterToggle>
        {options.map(chip)}
        {extraOptions.length > 0 && <span className="h-5 w-px shrink-0 bg-border" aria-hidden />}
        {extraOptions.map(chip)}
      </div>
    </fieldset>
  );
}
