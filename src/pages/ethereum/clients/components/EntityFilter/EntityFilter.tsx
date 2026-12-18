import { type JSX, useMemo, useState } from 'react';
import { Combobox, ComboboxButton, ComboboxInput, ComboboxOption, ComboboxOptions } from '@headlessui/react';
import { CheckIcon, ChevronUpDownIcon, XMarkIcon } from '@heroicons/react/16/solid';
import clsx from 'clsx';
import { type EntityOption } from '@/pages/ethereum/clients/utils/client-share';

export interface EntityFilterProps {
  /** Selected entity, undefined for all */
  value?: string;
  onChange: (entity: string | undefined) => void;
  /** Entities to pick from, largest first */
  options: EntityOption[];
  disabled?: boolean;
  /** Width classes; defaults to a fixed width beside the other filters */
  className?: string;
}

/** Matches beyond this are left for the search box to narrow down */
const MAX_VISIBLE = 100;

/**
 * Searchable entity selector for the filter bar, by display name, with each entity's active validator count.
 */
export function EntityFilter({
  value,
  onChange,
  options,
  disabled = false,
  className = 'w-full sm:w-60',
}: EntityFilterProps): JSX.Element {
  const [search, setSearch] = useState('');

  const matches = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return options;
    return options.filter(
      option => option.label.toLowerCase().includes(term) || option.entity.toLowerCase().includes(term)
    );
  }, [options, search]);

  return (
    <Combobox
      value={value ?? null}
      onChange={(entity: string | null) => onChange(entity ?? undefined)}
      onClose={() => setSearch('')}
      disabled={disabled}
      immediate
    >
      <div className={clsx('relative', className)}>
        <ComboboxInput
          aria-label="Entity"
          placeholder="All entities"
          displayValue={(entity: string | null) =>
            entity === null ? '' : (options.find(option => option.entity === entity)?.label ?? entity)
          }
          onChange={event => setSearch(event.target.value)}
          className="h-8 w-full rounded-sm border border-border bg-surface pr-14 pl-2.5 text-sm text-foreground transition-colors placeholder:text-foreground hover:border-primary-40 focus:border-primary-50 focus:outline-hidden disabled:cursor-not-allowed disabled:opacity-50"
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            aria-label="Clear entity filter"
            className="absolute inset-y-0 right-7 flex items-center px-1 text-muted hover:text-foreground"
          >
            <XMarkIcon className="size-4" />
          </button>
        )}
        <ComboboxButton className="absolute inset-y-0 right-0 flex items-center pr-2" aria-label="Show entities">
          <ChevronUpDownIcon aria-hidden="true" className="size-4 text-muted" />
        </ComboboxButton>
      </div>

      <ComboboxOptions
        anchor="bottom start"
        transition
        className="z-9999 mt-1 w-input-min-80 overflow-auto rounded-sm border border-border bg-surface shadow-lg anchor-max-h-72 empty:invisible data-leave:transition data-leave:duration-100 data-leave:ease-in data-closed:data-leave:opacity-0"
      >
        {matches.length === 0 && search.trim() !== '' && (
          <div className="px-3 py-2 text-sm text-muted">No entity matches &ldquo;{search.trim()}&rdquo;</div>
        )}
        {matches.slice(0, MAX_VISIBLE).map(option => (
          <ComboboxOption
            key={option.entity}
            value={option.entity}
            className="group flex cursor-pointer items-center justify-between gap-3 px-2.5 py-1.5 text-sm text-foreground select-none data-focus:bg-surface-hover data-selected:text-primary"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate" title={option.entity}>
                {option.label}
              </span>
              <CheckIcon aria-hidden="true" className="hidden size-4 shrink-0 group-data-selected:block" />
            </span>
            <span className="shrink-0 text-xs text-muted tabular-nums">
              {option.validators.toLocaleString()} validators
            </span>
          </ComboboxOption>
        ))}
        {matches.length > MAX_VISIBLE && (
          <div className="px-3 py-2 text-xs text-muted">
            {(matches.length - MAX_VISIBLE).toLocaleString()} more, type to narrow down
          </div>
        )}
      </ComboboxOptions>
    </Combobox>
  );
}
