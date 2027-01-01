import { useId, type JSX } from 'react';

import type { StripesProps } from './TimeGraph.types';

/** Marks a stretch of a graph that has no data yet, so it can't pass for a quiet one */
export function Stripes({ x, y, width, height }: StripesProps): JSX.Element | null {
  const patternId = useId();
  if (width <= 0) return null;
  return (
    <>
      <pattern id={patternId} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line y2={6} className="stroke-foreground-25" />
      </pattern>
      <rect x={x} y={y} width={width} height={height} fill={`url(#${patternId})`} />
    </>
  );
}
