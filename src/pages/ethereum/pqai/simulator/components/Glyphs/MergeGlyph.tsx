import type { JSX } from 'react';

/** Corners of the four small validators, left or right and top or bottom */
const CORNERS = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
] as const;
const SIDE = 16;
const APART = 5;

/**
 * Four small validators that slide together into a large one as `merged` goes from 0 to 1, in step with a slider. Drawn
 * like the pictures in "How this works".
 */
export function MergeGlyph({ merged, className }: { merged: number; className: string }): JSX.Element {
  const gap = APART * (1 - merged);
  const side = (SIDE - gap) / 2;
  return (
    <svg viewBox={`0 0 ${SIDE} ${SIDE}`} aria-hidden className={className}>
      {CORNERS.map(([right, down]) => (
        <rect
          key={`${right}${down}`}
          width={side + (merged === 1 ? 0.2 : 0)}
          height={side + (merged === 1 ? 0.2 : 0)}
          rx={1.6 * (1 - merged)}
          className="fill-primary transition-all duration-200 ease-out motion-reduce:transition-none"
          style={{ transform: `translate(${right * (side + gap)}px, ${down * (side + gap)}px)` }}
        />
      ))}
    </svg>
  );
}
