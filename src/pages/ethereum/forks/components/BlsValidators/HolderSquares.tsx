import type { JSX } from 'react';
import clsx from 'clsx';
import { PER_SQUARE, toSquares, type BlsState, type Holder } from '@/pages/ethereum/forks/utils/bls-validators';
import { useWidth } from './useWidth';

/** What a square stands for: a state today or, at Izar, whether it converted in time */
type SquareKind = BlsState | 'converted' | 'locked';

const KINDS: Record<SquareKind, { label: string; fillClassName: string; keyClassName: string }> = {
  active: { label: 'Attesting', fillClassName: 'fill-foreground-40', keyClassName: 'bg-foreground-40' },
  silent: {
    label: 'Silent for 6 months',
    fillClassName: 'fill-transparent stroke-foreground-60',
    keyClassName: 'outline -outline-offset-1 outline-foreground-60',
  },
  exited: { label: 'Exited, stuck', fillClassName: 'fill-foreground', keyClassName: 'bg-foreground' },
  converted: { label: 'Converted', fillClassName: 'fill-success', keyClassName: 'bg-success' },
  locked: { label: 'Left on 0x00', fillClassName: 'fill-danger', keyClassName: 'bg-danger' },
};
const TODAY: readonly BlsState[] = ['active', 'silent', 'exited'];

export function SquareLegend({ isAtIzar }: { isAtIzar: boolean }): JSX.Element {
  return (
    <ul className="flex flex-wrap gap-x-3.5 gap-y-1 text-xs/5 text-foreground-70">
      {(isAtIzar ? (['converted', 'locked'] as const) : TODAY).map(kind => (
        <li key={kind} className="flex items-center gap-1.5">
          <span aria-hidden className={clsx('size-2.75 rounded-2xs', KINDS[kind].keyClassName)} />
          {KINDS[kind].label}
        </li>
      ))}
      <li>1 square = {PER_SQUARE} validators</li>
    </ul>
  );
}

export interface HolderGroup extends Holder {
  key: string;
  name: string;
  /** Validators expected to convert by Izar */
  leaving: number;
}

function Squares({ group, width, isAtIzar }: { group: HolderGroup; width: number; isAtIzar: boolean }): JSX.Element {
  const pitch = width > 600 ? 11 : 8;
  const side = pitch - 2;
  const kinds: readonly SquareKind[] = isAtIzar ? ['converted', 'locked'] : TODAY;
  const parts = isAtIzar ? [group.leaving, group.count - group.leaving] : TODAY.map(state => group.states[state]);
  const kindOf = toSquares(parts).flatMap((count, i) => Array<SquareKind>(count).fill(kinds[i]!));
  const columns = Math.min(
    Math.floor(width / pitch),
    Math.max(Math.ceil(kindOf.length / 8), Math.min(kindOf.length, 8))
  );
  const squares = kindOf.map((kind, i) => ({ kind, x: (i % columns) * pitch, y: Math.floor(i / columns) * pitch }));
  return (
    <svg
      aria-hidden
      width={columns * pitch - 2}
      height={Math.ceil(squares.length / columns) * pitch - 2}
      className="max-w-full"
    >
      {squares.map(({ kind, x, y }) => {
        // Half its outline would fall outside a hollow square
        const inset = kind === 'silent' ? 0.5 : 0;
        return (
          <rect
            key={`${x} ${y}`}
            x={x + inset}
            y={y + inset}
            width={side - 2 * inset}
            height={side - 2 * inset}
            rx={1.5}
            className={KINDS[kind].fillClassName}
          />
        );
      })}
    </svg>
  );
}

/** Every 0x00 validator as part of a square, gathered by who holds it. A group can be picked to read more about it */
export function HolderSquares({
  groups,
  isAtIzar,
  format,
  picked,
  onPick,
}: {
  groups: readonly HolderGroup[];
  isAtIzar: boolean;
  format: (group: HolderGroup) => string;
  picked: string | undefined;
  onPick: (key: string | undefined) => void;
}): JSX.Element {
  const [ref, width] = useWidth<HTMLDivElement>();
  return (
    <div ref={ref} className="flex flex-wrap items-start gap-x-7 gap-y-4.5">
      {width > 0 &&
        groups.map(group => (
          <button
            key={group.key}
            type="button"
            aria-pressed={picked === group.key}
            onClick={() => onPick(picked === group.key ? undefined : group.key)}
            className={clsx(
              'max-w-full cursor-pointer rounded-xs text-left transition-opacity focus:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-4 focus-visible:ring-offset-surface',
              picked !== undefined && picked !== group.key && 'opacity-40'
            )}
          >
            <span className="block text-sm/5 font-semibold text-foreground">{group.name}</span>
            <span className="mb-1.5 block text-xs/4.5 text-foreground-70 tabular-nums">{format(group)}</span>
            <Squares group={group} width={width} isAtIzar={isAtIzar} />
          </button>
        ))}
    </div>
  );
}
