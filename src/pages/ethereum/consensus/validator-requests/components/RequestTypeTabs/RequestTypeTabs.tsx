import type { JSX } from 'react';
import { Tab, TabList } from '@headlessui/react';
import { CheckCircleIcon } from '@heroicons/react/16/solid';
import clsx from 'clsx';

import { REQUEST_TYPES } from '@/pages/ethereum/validators/utils/execution-requests';

import { REQUEST_TYPE_TABS } from '@/pages/ethereum/consensus/validator-requests/constants';

import type { RequestTypeTabsProps } from './RequestTypeTabs.types';

/**
 * One card per request type with how many took effect, as the tabs that pick the type the rest of the page shows.
 * Render inside a TabGroup.
 */
export function RequestTypeTabs({ counts }: RequestTypeTabsProps): JSX.Element {
  return (
    <TabList aria-label="Request type" className="grid grid-cols-2 gap-3 xl:grid-cols-5">
      {REQUEST_TYPES.map(type => {
        const { sent, applied, unknown } = counts[type];
        return (
          <Tab
            key={type}
            className={({ selected }) =>
              clsx(
                'flex min-h-11 flex-col items-start rounded-sm px-4 py-3 text-left transition-shadow last:col-span-2 sm:px-5 xl:last:col-span-1',
                'focus:outline-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                selected
                  ? 'bg-primary-wash ring-2 ring-primary ring-inset'
                  : 'cursor-pointer ring-1 ring-border ring-inset hover:ring-muted-50'
              )
            }
          >
            {({ selected }) => (
              <>
                <span
                  className={clsx(
                    'flex items-center gap-1.5 text-xs/5',
                    selected ? 'font-semibold text-foreground' : 'font-medium text-muted'
                  )}
                >
                  {REQUEST_TYPE_TABS[type].label}
                  {selected && <CheckCircleIcon aria-hidden="true" className="size-4 text-primary" />}
                </span>
                <span className="mt-1 text-2xl/8 font-semibold text-foreground tabular-nums">
                  {applied.toLocaleString()}
                </span>
                <span className="text-xs/5 text-muted">
                  of {sent.toLocaleString()} took effect
                  {unknown > 0 && `, ${unknown.toLocaleString()} unclear`}
                </span>
              </>
            )}
          </Tab>
        );
      })}
    </TabList>
  );
}
