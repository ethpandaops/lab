import type { JSX } from 'react';

import { MergeGlyph } from './MergeGlyph';

/** A scenario in miniature: how far the largest stakers merge, and beside them everyone else */
export function ScenarioGlyph({ largest, others }: { largest: number; others: number }): JSX.Element {
  return (
    <span className="flex shrink-0 items-end gap-1">
      <MergeGlyph merged={largest} className="size-4" />
      <MergeGlyph merged={others} className="size-2.5" />
    </span>
  );
}
