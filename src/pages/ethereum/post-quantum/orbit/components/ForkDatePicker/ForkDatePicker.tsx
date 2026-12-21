import { Fragment, type JSX } from 'react';
import clsx from 'clsx';

import { DatePicker } from '@/components/DateTimePickers/DatePicker/DatePicker';
import { FORK_DATES } from '@/pages/ethereum/post-quantum/orbit/constants';
import { formatDayLabel } from '@/pages/ethereum/validators/utils/overview';

import type { ForkDatePickerProps } from './ForkDatePicker.types';

const TODAY = 'today';

const toDay = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const fromDay = (day: string): Date => {
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/**
 * The day PQ-Orbit forks: today, a date the plans name, or one picked on a calendar, with what each named date is and
 * where it comes from. The options wrap rather than scroll on a narrow screen. `children`, such as a pace control,
 * sit beside them.
 */
export function ForkDatePicker({ latestDay, value, onChange, disabled, children }: ForkDatePickerProps): JSX.Element {
  const presets = FORK_DATES.filter(d => d.day > latestDay);
  const options = [{ value: TODAY, label: 'Today' }, ...presets.map(d => ({ value: d.day, label: d.short }))];
  const preset = options.some(o => o.value === value);
  const picked = value !== null && value > latestDay && !preset ? value : null;
  const current = value !== null && preset ? value : picked ? null : TODAY;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-foreground">Fork date</span>
          <div
            role="group"
            aria-label="Fork date"
            className="inline-flex flex-wrap items-center gap-0.5 rounded-sm bg-surface p-0.5 ring-1 ring-border ring-inset"
          >
            {options.map(o => (
              <button
                key={o.value}
                type="button"
                aria-pressed={o.value === current}
                disabled={disabled}
                onClick={() => onChange(o.value === TODAY ? null : o.value)}
                className={clsx(
                  'h-7 shrink-0 rounded-xs px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-50',
                  o.value === current
                    ? 'bg-primary-15 text-primary'
                    : 'text-muted hover:bg-muted-10 hover:text-foreground',
                  'disabled:cursor-not-allowed disabled:text-muted-40 disabled:hover:bg-transparent'
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
          <DatePicker
            inline={false}
            selected={picked ? fromDay(picked) : null}
            onChange={(date: Date | null) => onChange(date ? toDay(date) : null)}
            minDate={fromDay(latestDay)}
            dateFormat="MMM d, yyyy"
            placeholderText="Pick a date"
            disabled={disabled}
            className="h-8 w-32 rounded-sm border border-border bg-surface px-3 text-xs text-foreground"
          />
        </div>
        {children}
      </div>
      {presets.length > 0 && (
        <dl className="grid grid-cols-auto-1fr gap-x-4 gap-y-1 text-xs">
          {presets.map(d => (
            <Fragment key={d.day}>
              <dt className="text-muted tabular-nums">{formatDayLabel(d.day)}</dt>
              <dd className="text-foreground">
                {d.label} (
                <a href={d.href} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                  {d.source}
                </a>
                )
              </dd>
            </Fragment>
          ))}
        </dl>
      )}
    </div>
  );
}
