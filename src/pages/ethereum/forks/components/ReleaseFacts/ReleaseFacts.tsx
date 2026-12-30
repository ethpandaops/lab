import type { JSX } from 'react';
import clsx from 'clsx';
import { Card } from '@/components/Layout/Card';
import type { ReleaseFactsProps } from './ReleaseFacts.types';
import { FactPicture } from './FactPicture';

/** What a required release changes and why, as pictures, and how long the change lasts */
export function ReleaseFacts({ facts, timeline }: ReleaseFactsProps): JSX.Element {
  return (
    <Card title="What the change does">
      <div className="flex flex-col gap-6">
        <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2 xl:grid-cols-4">
          {facts.map(({ picture, title, text }) => (
            <li key={title} className="flex flex-col gap-3">
              <FactPicture name={picture} />
              <div>
                <h4 className="text-sm/6 font-semibold text-foreground">{title}</h4>
                <p className="text-sm/6 text-foreground-70">{text}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="border-t border-border pt-5">
          <h4 className="mb-2 text-sm/6 font-semibold text-foreground">{timeline.title}</h4>
          <ol className="flex gap-1">
            {timeline.phases.map(({ when, state, on }) => (
              <li key={when} className="flex min-w-0 flex-1 flex-col gap-1">
                <div
                  className={clsx(
                    'flex flex-1 items-center rounded-xs px-3 py-2 text-sm/5 font-medium text-foreground',
                    on ? 'bg-success-20' : 'border border-dashed border-foreground-40'
                  )}
                >
                  {state}
                </div>
                <div className="text-xs/5 text-foreground-70">{when}</div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Card>
  );
}
