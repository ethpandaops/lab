import type { JSX } from 'react';
import clsx from 'clsx';

import type { SettingTabsProps } from './SettingTabs.types';

/** Groups of settings, one at a time. A dot marks a group with something changed in it */
export function SettingTabs<T extends string>({ label, tabs, value, onChange }: SettingTabsProps<T>): JSX.Element {
  return (
    <div role="tablist" aria-label={label} className="flex border-b border-border">
      {tabs.map(t => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === value}
          onClick={() => onChange(t.id)}
          className={clsx(
            '-mb-px flex h-8 flex-1 items-center justify-center gap-1 border-b-2 text-xs font-medium transition-colors focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-50 max-lg:h-11 max-lg:text-sm',
            t.id === value
              ? 'border-primary text-primary'
              : 'border-transparent text-muted hover:border-border hover:text-foreground'
          )}
        >
          {t.label}
          {t.changed > 0 && (
            <span className="size-1.5 rounded-full bg-primary">
              <span className="sr-only">{t.changed} changed</span>
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
