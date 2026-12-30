import type { JSX } from 'react';
import { Popover, PopoverButton } from '@headlessui/react';
import clsx from 'clsx';
import { InformationCircleIcon } from '@heroicons/react/16/solid';

import { PopoverPanel } from '@/components/Overlays/Popover';

import type { HintProps } from './Hint.types';

/** A rule one click or tap away, behind an icon beside a label or, in a row with no room for one, the label itself */
export function Hint({ about, label, tone = 'primary', children }: HintProps): JSX.Element {
  return (
    <Popover as="span" className="inline-flex">
      <PopoverButton
        aria-label={`About ${about}`}
        className={clsx(
          'relative cursor-pointer transition-colors before:absolute before:-inset-2 hover:text-foreground focus:outline-hidden focus-visible:ring-2',
          tone === 'neutral' ? 'focus-visible:ring-foreground' : 'focus-visible:ring-primary',
          label
            ? 'rounded-xs whitespace-nowrap text-muted decoration-muted-50 decoration-dotted underline-offset-4 hover:underline data-open:text-foreground data-open:underline'
            : tone === 'neutral'
              ? 'rounded-full text-foreground-40 data-open:text-foreground'
              : 'rounded-full text-muted-50 data-open:text-primary'
        )}
      >
        {label ?? <InformationCircleIcon className="size-4" />}
      </PopoverButton>
      <PopoverPanel
        anchor={{ to: 'bottom start', gap: 6, padding: 12 }}
        className="z-50 px-3 py-2 text-xs/5 font-normal text-foreground"
      >
        <p className="max-w-64">{children}</p>
      </PopoverPanel>
    </Popover>
  );
}
