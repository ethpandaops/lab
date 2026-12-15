import type { JSX } from 'react';

import { Checkbox } from '@/components/Forms/Checkbox';

import type { EntityPickerProps } from './EntityPicker.types';

/**
 * A checkbox for each entity offered, to pick several.
 */
export function EntityPicker({ legend, options, selected, onChange, disabled, names }: EntityPickerProps): JSX.Element {
  const chosen = new Set(selected);
  return (
    <fieldset disabled={disabled} className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium text-foreground">{legend}</legend>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-4">
        {options.map(entity => (
          <label key={entity} className="flex min-w-0 items-center gap-2 text-sm text-foreground">
            <Checkbox
              checked={chosen.has(entity)}
              disabled={disabled}
              onChange={checked => onChange(checked ? [...selected, entity] : selected.filter(e => e !== entity))}
            />
            <span className="truncate">{names.name(entity)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
