import { type JSX } from 'react';
import { clsx } from 'clsx';
import { Label, Listbox, ListboxButton, ListboxOption, ListboxOptions } from '@headlessui/react';
import { CheckIcon, ChevronUpDownIcon } from '@heroicons/react/16/solid';
import type { SelectMenuProps } from './SelectMenu.types';

/**
 * Generic select menu component using Headless UI Listbox.
 *
 * Features:
 * - Fully accessible keyboard navigation
 * - Dark mode support
 * - Optional icons for each option
 * - The hovered option gets a background wash; the selected option is primary with a trailing check
 * - Customizable styling
 * - Type-safe with TypeScript generics
 *
 * @example
 * ```tsx
 * const options = [
 *   { value: 'us', label: 'United States', icon: <FlagIcon /> },
 *   { value: 'ca', label: 'Canada', icon: <FlagIcon /> },
 * ];
 *
 * <SelectMenu
 *   value={selectedCountry}
 *   onChange={setSelectedCountry}
 *   options={options}
 *   label="Country"
 *   showLabel
 * />
 * ```
 */
export function SelectMenu<T>({
  value,
  onChange,
  options,
  showLabel = false,
  label,
  placeholder = 'Select...',
  className = '',
  disabled = false,
  expandToFit = false,
  rounded = true,
}: SelectMenuProps<T>): JSX.Element {
  const selectedOption = options.find(opt => opt.value === value);

  return (
    <Listbox value={value} onChange={onChange} disabled={disabled}>
      {showLabel && label && <Label className="block text-sm/6 font-medium text-foreground">{label}</Label>}
      <div className={clsx('relative', showLabel && 'mt-2', className)}>
        <ListboxButton
          className={clsx(
            'relative h-8 cursor-pointer border border-border bg-surface pr-8 pl-2.5 text-left text-sm transition-colors hover:border-primary-40 disabled:cursor-not-allowed disabled:opacity-50',
            rounded && 'rounded-sm',
            expandToFit ? 'w-auto min-w-35' : 'w-full'
          )}
          data-disabled={disabled || undefined}
        >
          <span className="flex items-center gap-2">
            {selectedOption?.icon && (
              <span className="flex size-5 shrink-0 items-center justify-center">{selectedOption.icon}</span>
            )}
            <span className={clsx('block text-foreground', expandToFit ? 'whitespace-nowrap' : 'truncate')}>
              {selectedOption?.label ?? placeholder}
            </span>
          </span>
          <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2">
            <ChevronUpDownIcon aria-hidden="true" className="size-4 text-muted" />
          </span>
        </ListboxButton>

        <ListboxOptions
          anchor="bottom start"
          transition
          className={clsx(
            'z-9999 mt-1 max-h-60 overflow-auto rounded-sm border border-border bg-surface data-leave:transition data-leave:duration-100 data-leave:ease-in data-closed:data-leave:opacity-0',
            expandToFit ? 'w-max' : 'w-button'
          )}
        >
          {options.map(option => (
            <ListboxOption
              key={String(option.value)}
              value={option.value}
              className="relative cursor-pointer py-1.5 pr-9 pl-2.5 text-sm text-foreground transition-colors select-none data-focus:bg-surface-hover data-selected:text-primary"
            >
              {({ selected }) => (
                <>
                  <span className="flex items-center gap-2">
                    {option.icon && (
                      <span className="flex size-5 shrink-0 items-center justify-center">{option.icon}</span>
                    )}
                    <span className={clsx('block', expandToFit ? 'whitespace-nowrap' : 'truncate')}>
                      {option.label}
                    </span>
                  </span>
                  {selected && (
                    <span className="absolute inset-y-0 right-0 flex items-center pr-2.5">
                      <CheckIcon aria-hidden="true" data-testid="select-menu-check" className="size-4" />
                    </span>
                  )}
                </>
              )}
            </ListboxOption>
          ))}
        </ListboxOptions>
      </div>
    </Listbox>
  );
}
