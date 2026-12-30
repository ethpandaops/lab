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
      <ul className="grid gap-x-6 gap-y-4 md:grid-cols-2 xl:grid-cols-5">
        {facts.map(({ picture, title, text }) => (
          <li key={title} className="flex items-center gap-4 xl:flex-col xl:items-start xl:gap-2">
            {picture && <FactPicture name={picture} />}
            <div>
              <h3 className="text-sm/5 font-semibold text-foreground">{title}</h3>
              <p className="text-sm/5 text-foreground-70">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
