import type { ElementType, JSX } from 'react';
import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from '@headlessui/react';

import clsx from 'clsx';
import { ChevronDownIcon } from '@heroicons/react/16/solid';
import type { WordMenuProps } from './WordMenu.types';

/** A word that can be swapped for another: underlined with dashes in a sentence, or a quiet button in a row of controls */
export function WordMenu<T extends string>({
  label,
  value,
  word,
  options,
  inRow = false,
  onChange,
}: WordMenuProps<T>): JSX.Element {
  return (
    <Listbox<ElementType, T | null> value={value} onChange={next => next !== null && onChange(next)}>
      <ListboxButton
        aria-label={`${label}: ${word}`}
        className={clsx(
          'relative cursor-pointer font-medium text-foreground transition-colors focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary',
          inRow
            ? 'flex h-8 items-center gap-1 rounded-xs px-2 text-sm whitespace-nowrap hover:bg-muted-10 data-open:bg-muted-10'
            : 'rounded-xs underline decoration-muted-50 decoration-dashed underline-offset-4 before:absolute before:-inset-x-3 before:-inset-y-2 hover:text-primary data-open:text-primary'
        )}
      >
        {word}
        {inRow && <ChevronDownIcon className="size-4 text-muted" />}
      </ListboxButton>
      <ListboxOptions
        anchor={{ to: inRow ? 'bottom start' : 'bottom', gap: 8, padding: 12 }}
        transition
        className="z-50 w-72 rounded-sm bg-surface p-1 ring-1 ring-border transition duration-100 focus:outline-hidden data-closed:opacity-0"
      >
        {options.map(o => (
          <ListboxOption
            key={o.id}
            value={o.id}
            className="group flex cursor-pointer items-center gap-3 rounded-xs px-3 py-2 select-none data-focus:bg-muted-10"
          >
            {o.picture}
            <span className="flex flex-col">
              <span className="text-sm/5 font-medium text-foreground group-data-selected:text-primary">{o.label}</span>
              {o.detail && <span className="text-xs/4 text-muted">{o.detail}</span>}
            </span>
          </ListboxOption>
        ))}
      </ListboxOptions>
    </Listbox>
  );
}
