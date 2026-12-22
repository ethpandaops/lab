import type { JSX } from 'react';
import clsx from 'clsx';

import { ITEM_PARTS, type ItemCounts } from '@/pages/ethereum/execution/block-access-lists/utils/item-parts';

/** One access list as a bar split into its parts, as long as its share of `max` items */
export function ItemsBar({
  counts,
  max,
  muted = false,
}: {
  counts: ItemCounts;
  max: number;
  /** A list to compare against rather than the one on show */
  muted?: boolean;
}): JSX.Element {
  return (
    <div aria-hidden className={clsx('flex h-3 w-full overflow-hidden rounded-2xs', muted && 'opacity-50')}>
      {ITEM_PARTS.map(part => (
        <span
          key={part.key}
          className={part.className}
          style={{ width: `${max ? (counts[part.key] / max) * 100 : 0}%` }}
        />
      ))}
    </div>
  );
}
