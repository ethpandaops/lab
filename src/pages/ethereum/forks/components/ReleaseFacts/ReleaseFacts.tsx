import type { JSX } from 'react';
import { ArrowTopRightOnSquareIcon } from '@heroicons/react/16/solid';
import { Card } from '@/components/Layout/Card';
import type { ReleaseFactsProps } from './ReleaseFacts.types';
import { FactPicture } from './FactPicture';

/** What a required release changes, a picture and a line for each fact, with links to where the facts come from */
export function ReleaseFacts({ facts, links }: ReleaseFactsProps): JSX.Element {
  return (
    <Card
      header={
        <div className="flex flex-wrap items-center justify-between gap-x-6">
          <h2 className="text-sm/6 font-semibold text-foreground">What the change does</h2>
          <ul className="flex gap-x-4">
            {links.map(({ label, href }) => (
              <li key={href}>
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-sm/6 text-foreground underline decoration-foreground-25 underline-offset-4 hover:decoration-foreground"
                >
                  {label}
                  <ArrowTopRightOnSquareIcon aria-hidden className="size-3.5 text-foreground-60" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      }
    >
      <ul className="grid gap-x-6 gap-y-3 md:grid-cols-2">
        {facts.map(({ picture, text }) => (
          <li key={text} className="flex items-center gap-4 text-sm/5 text-foreground">
            {picture && <FactPicture name={picture} />}
            {text}
          </li>
        ))}
      </ul>
    </Card>
  );
}
