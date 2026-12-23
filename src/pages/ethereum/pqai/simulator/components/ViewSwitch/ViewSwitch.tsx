import type { JSX } from 'react';
import clsx from 'clsx';

import { viewInfo, VIEWS } from '@/pages/ethereum/pqai/simulator/utils/scenario';

import type { ViewSwitchProps } from './ViewSwitch.types';

/** Whose share of the core the rings and answers under it count, and what that party has a say in */
export function ViewSwitch({ value, onChange }: ViewSwitchProps): JSX.Element {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-border px-4">
      <div role="group" aria-label="Count the core by" className="flex gap-6 max-sm:flex-1 max-sm:justify-between">
        {VIEWS.map(v => (
          <button
            key={v.id}
            type="button"
            aria-pressed={v.id === value}
            onClick={() => onChange(v.id)}
            className={clsx(
              '-mb-px h-10 cursor-pointer border-b-2 text-sm font-medium whitespace-nowrap transition-colors focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary max-lg:h-11',
              v.id === value ? 'border-primary text-foreground' : 'border-transparent text-muted hover:text-foreground'
            )}
          >
            {v.label}
          </button>
        ))}
      </div>
      <span className="text-right text-xs/4 text-balance text-muted max-sm:hidden">{viewInfo(value).does}</span>
    </div>
  );
}
