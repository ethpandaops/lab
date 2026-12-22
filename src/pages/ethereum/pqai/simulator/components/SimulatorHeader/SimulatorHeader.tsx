import type { JSX } from 'react';

import { Header } from '@/components/Layout/Header';

import type { SimulatorHeaderProps } from './SimulatorHeader.types';

/** The page's title and question, the same whatever state its data is in */
export function SimulatorHeader({ children }: SimulatorHeaderProps): JSX.Element {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <Header
        title="Orbit Simulator"
        description="If big stakers merge their validators, who ends up controlling the core?"
        className="mb-0!"
      />
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}
