import { useState, type JSX } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowRightIcon } from '@heroicons/react/20/solid';

import { MergeGlyph } from '@/pages/ethereum/pqai/simulator/components/Glyphs';
import { LIDO } from '@/pages/ethereum/pqai/simulator/utils/owners';
import { DEFAULT_SCENARIO, withView } from '@/pages/ethereum/pqai/simulator/utils/scenario';
import { changedSearch } from '@/pages/ethereum/pqai/simulator/utils/search';

import type { SimulatorLinkProps } from './SimulatorLink.types';

/** Surface left between two slices, as a share of the ring */
const GAP = 0.008;

/**
 * The way to the simulator, under the core it starts from: the same core as a small ring, with validators inside that
 * merge while it is pointed at.
 */
export function SimulatorLink({ segments, view }: SimulatorLinkProps): JSX.Element {
  const [merged, setMerged] = useState(false);
  const splitsLido = view.by === 'organisation' && view.split.includes(LIDO);
  const scenario = {
    ...withView(DEFAULT_SCENARIO, view.by),
    lido: splitsLido ? ('split' as const) : DEFAULT_SCENARIO.lido,
  };
  const starts = segments.map((_, i) => segments.slice(0, i).reduce((sum, s) => sum + s.share, 0));
  return (
    <Link
      to="/ethereum/pqai/simulator"
      search={changedSearch(scenario, null)}
      onPointerEnter={() => setMerged(true)}
      onPointerLeave={() => setMerged(false)}
      onFocus={() => setMerged(true)}
      onBlur={() => setMerged(false)}
      className="group -mx-4 -my-3 flex items-center gap-4 px-4 py-3 transition-colors hover:bg-muted-10 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset sm:-mx-5 sm:px-5"
    >
      <span className="relative flex size-14 shrink-0 items-center justify-center">
        <svg viewBox="0 0 56 56" aria-hidden className="absolute inset-0 size-full -rotate-90 fill-none">
          {segments.map((s, i) => (
            <circle
              key={s.key}
              cx={28}
              cy={28}
              r={23}
              pathLength={1}
              stroke={s.color}
              strokeWidth={9}
              strokeDasharray={`${Math.max(0, s.share - GAP)} 1`}
              strokeDashoffset={-(starts[i] ?? 0)}
            />
          ))}
        </svg>
        <MergeGlyph merged={merged ? 1 : 0} className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base/6 font-semibold text-foreground">What if big stakers merge?</span>
        <span className="block text-sm/5 text-muted">Choose who merges and see who holds the core at the fork</span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5 text-sm font-medium text-primary">
        <span className="max-sm:sr-only">Open the simulator</span>
        <ArrowRightIcon className="size-5 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" />
      </span>
    </Link>
  );
}
