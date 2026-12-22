import type { JSX } from 'react';

interface PageIconProps {
  className?: string;
}

/**
 * Heroicons' 24px outline frame: 1.5 stroke, round caps and joins. Paths keep to its 0.75 + 1.5n grid where they can,
 * which puts each stroke on whole pixels at the sidebar's 16px.
 */
function OutlineIcon({ className, d }: PageIconProps & { d: string }): JSX.Element {
  return (
    <svg
      className={className}
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

/**
 * Tower crane lowering a block: a builder delivering its payload
 */
export function BuildersIcon({ className }: PageIconProps): JSX.Element {
  return (
    <OutlineIcon
      className={className}
      d="M3 20.25h7.5M6.75 20.25v-18l7.5 3M2.25 5.25h19.5M16.5 5.25v5.25M13.875 10.5h5.25c0.621 0 1.125 0.504 1.125 1.125v5.25c0 0.621-0.504 1.125-1.125 1.125h-5.25a1.125 1.125 0 0 1-1.125-1.125v-5.25c0-0.621 0.504-1.125 1.125-1.125Z"
    />
  );
}

/**
 * Checkpoint flag on a block, with the rest of the row after it: slot 0 and the slots that follow
 */
export function EpochBoundaryIcon({ className }: PageIconProps): JSX.Element {
  return (
    <OutlineIcon
      className={className}
      d="M3.375 14.25h5.25c0.621 0 1.125 0.504 1.125 1.125v5.25c0 0.621-0.504 1.125-1.125 1.125h-5.25a1.125 1.125 0 0 1-1.125-1.125v-5.25c0-0.621 0.504-1.125 1.125-1.125ZM6 14.25V2.25M6 3h12l-2.25 3L18 9H6M13.5 18h1.5M19.5 18h1.5"
    />
  );
}

/**
 * Chain that splits, one side reaching a new block and the old side trailing off
 */
export function ForksIcon({ className }: PageIconProps): JSX.Element {
  return (
    <OutlineIcon
      className={className}
      d="M3.375 8.25h4.5c0.621 0 1.125 0.504 1.125 1.125v5.25c0 0.621-0.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 0 1-1.125-1.125v-5.25c0-0.621 0.504-1.125 1.125-1.125ZM16.125 2.25h4.5c0.621 0 1.125 0.504 1.125 1.125v4.5c0 0.621-0.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 0 1-1.125-1.125v-4.5c0-0.621 0.504-1.125 1.125-1.125ZM9 12h.75A2.25 2.25 0 0 0 12 9.75v-1.875a2.25 2.25 0 0 1 2.25-2.25H15M9.75 12A2.25 2.25 0 0 1 12 14.25v2.25a2.25 2.25 0 0 0 2.25 2.25M17.25 18.75H18M21 18.75h.75"
    />
  );
}

/**
 * Block with a list set beside it: the accounts and slots the block touches
 */
export function BlockAccessListsIcon({ className }: PageIconProps): JSX.Element {
  return (
    <OutlineIcon
      className={className}
      d="M6.75 2.25 2.25 4.875v5.25l4.5 2.625 4.5-2.625v-5.25L6.75 2.25ZM2.25 4.875 6.75 7.5l4.5-2.625M6.75 7.5v5.25M15 5.25h6.75M15 9.75h6.75M2.25 16.5h19.5M2.25 21h12"
    />
  );
}

/**
 * Two layers of state with a plus above them: a layer added. Pairs with StateExpiryIcon
 */
export function StateGrowthIcon({ className }: PageIconProps): JSX.Element {
  return (
    <OutlineIcon
      className={className}
      d="M4.5 9.75h15a2.25 2.25 0 0 1 0 4.5h-15a2.25 2.25 0 0 1 0-4.5ZM4.5 17.25h15a2.25 2.25 0 0 1 0 4.5h-15a2.25 2.25 0 0 1 0-4.5ZM12 1.5v5.25M9.375 4.125h5.25M18.75 12h.008M18.75 19.5h.008"
    />
  );
}

/**
 * The same two layers under a dashed one: a layer gone. Pairs with StateGrowthIcon
 */
export function StateExpiryIcon({ className }: PageIconProps): JSX.Element {
  return (
    <OutlineIcon
      className={className}
      d="M4.5 9.75h15a2.25 2.25 0 0 1 0 4.5h-15a2.25 2.25 0 0 1 0-4.5ZM4.5 17.25h15a2.25 2.25 0 0 1 0 4.5h-15a2.25 2.25 0 0 1 0-4.5ZM18.75 12h.008M18.75 19.5h.008M4.5 2.25a2.25 2.25 0 0 0 0 4.5M8.25 2.25h1.5M8.25 6.75h1.5M14.25 2.25h1.5M14.25 6.75h1.5M19.5 2.25a2.25 2.25 0 0 1 0 4.5"
    />
  );
}
