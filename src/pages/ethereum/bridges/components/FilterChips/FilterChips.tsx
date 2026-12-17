import type { JSX } from 'react';
import { CheckIcon } from '@heroicons/react/16/solid';

import { FilterToggle } from '@/components/Forms/FilterBar';

import type { FilterChip, FilterChipsProps } from './FilterChips.types';

/** 44px tall on narrow screens, the shared 32px control height from sm up */
const CHIP = 'h-11 max-sm:px-2.5 sm:h-8 disabled:cursor-not-allowed disabled:opacity-50';

/**
 * A Bridges filter as a row of chips: one that clears the selection, then one per option. A picked chip shows a check
 * as well as the selected colour. The chips wrap onto more lines on a narrow screen.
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
      <div className="flex flex-wrap items-center gap-2">
        <FilterToggle selected={selected.length === 0} onClick={() => onChange([])} className={CHIP}>
          {selected.length === 0 && <CheckIcon className="size-3.5" aria-hidden />}
          {allLabel}
        </FilterToggle>
        {options.map(chip)}
        {extraOptions.length > 0 && (
          <span className="inline-flex items-center gap-2">
            <span className="h-5 w-px shrink-0 bg-border max-sm:hidden" aria-hidden />
            {extraOptions.map(chip)}
          </span>
        )}
      </div>
    </fieldset>
  );
}
