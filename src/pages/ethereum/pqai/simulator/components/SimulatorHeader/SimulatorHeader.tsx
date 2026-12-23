import type { JSX } from 'react';

import { Header } from '@/components/Layout/Header';

import type { SimulatorHeaderProps } from './SimulatorHeader.types';

/** The page's title and question, the same whatever state its data is in, with what its data is from and its actions */
export function SimulatorHeader({ note, children }: SimulatorHeaderProps): JSX.Element {
  return (
    <div className="mb-2 flex min-h-11 items-center justify-between gap-4 md:mb-4 md:items-start">
      <Header
        title="Orbit Simulator"
        description={
          <span className="flex flex-wrap items-center gap-x-3">
            If big stakers merge their validators, who ends up controlling the core?
            {note}
          </span>
        }
        className="mb-0! max-md:[&>p]:sr-only"
      />
      {children}
    </div>
  );
}
