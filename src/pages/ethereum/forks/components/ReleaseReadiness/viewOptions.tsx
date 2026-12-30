import type { JSX } from 'react';
import type { StakeCounted } from '@/pages/ethereum/forks/utils/required-releases';
import type { ReadinessView } from './ReleaseReadiness.types';

/** A choice with an icon, whose `data-part`s the switch moves */
export interface Option<T extends string> {
  value: T;
  label: string;
  icon: JSX.Element;
}

const NODES = [
  [3, 4],
  [13, 3],
  [12.5, 13],
] as const;

/** What the shares count */
export const VIEWS: readonly [Option<ReadinessView>, Option<ReadinessView>] = [
  {
    value: 'blocks',
    label: 'Blocks',
    icon: (
      <>
        {[
          [1.5, 8.5],
          [8.5, 8.5],
          [5, 1.5],
        ].map(([x, y]) => (
          <rect key={x} data-part="pop" x={x} y={y} width={6} height={6} rx={1.25} className="fill-current" />
        ))}
      </>
    ),
  },
  {
    value: 'nodes',
    label: 'Nodes',
    icon: (
      <>
        {NODES.map(([x, y]) => (
          <path
            key={x}
            data-part="link"
            d={`M8 8.5L${x} ${y}`}
            pathLength={1}
            strokeDasharray="1 1"
            className="stroke-current"
            strokeWidth={1.25}
          />
        ))}
        {[[8, 8.5] as const, ...NODES].map(([x, y], i) => (
          <circle key={x} data-part="pop" cx={x} cy={y} r={i === 0 ? 2.5 : 1.75} className="fill-current" />
        ))}
      </>
    ),
  },
];

/** Which stake the shares are of. The hatched part, as in the bar, is what can't be told */
export const STAKES: readonly [Option<StakeCounted>, Option<StakeCounted>] = [
  {
    value: 'all',
    label: 'All stake',
    icon: (
      <>
        <rect x={0.5} y={5} width={8} height={6} rx={1.25} className="fill-current" />
        <g transform="translate(9.5 5)">
          <path
            data-part="unfold"
            d="M0 5.5L5 0.5M0 2.5L2 0.5M3 5.5L5.5 3"
            className="stroke-current"
            strokeWidth={1.1}
            strokeLinecap="round"
          />
        </g>
      </>
    ),
  },
  {
    value: 'known',
    label: 'Known',
    icon: (
      <>
        <rect data-part="center" x={4} y={5} width={8} height={6} rx={1.25} className="fill-current" />
        <g transform="translate(12.5 5)">
          <path
            data-part="fold"
            d="M0 5.5L5 0.5M0 2.5L2 0.5M3 5.5L5.5 3"
            className="stroke-current"
            strokeWidth={1.1}
            strokeLinecap="round"
            opacity={0}
          />
        </g>
      </>
    ),
  },
];
