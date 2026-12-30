import { useEffect, useLayoutEffect, useMemo, useRef, useState, type JSX } from 'react';
import { createPortal } from 'react-dom';
import { Link } from '@tanstack/react-router';
import clsx from 'clsx';
import { ClientLogo } from '@/components/Ethereum/ClientLogo';
import {
  BLOCK_WINDOW_HOURS,
  totalCount,
  type ReleaseState,
  type StakeCounted,
} from '@/pages/ethereum/forks/utils/required-releases';
import { VersionLink } from '@/pages/ethereum/forks/components/VersionLink';
import type { GroupedBy, StakeCell, StakeGroup } from '@/pages/ethereum/forks/utils/stake-groups';
import { formatClientName } from '@/utils/graffiti';
import { formatShare } from '@/utils/number';
import { shortName } from '@/pages/ethereum/forks/utils/format-day';
import { layoutSquares, LABEL_HEIGHT, placeSquares } from './squares';
import { SquaresCanvas } from './SquaresCanvas';
import { chancePoints, wholeShare } from './shares';
import { STATES } from './states';

/** Below this width squares are smaller, so a phone fits more of them */
const NARROW = 600;
const CARD_WIDTH = 264;
/** Room a card needs under its group before it goes over it instead */
const CARD_HEIGHT = 200;
const EDGE = 12;

/** The mark of a state among squares, where what can't be told is hollow */
export function SquareKey({ state }: { state: ReleaseState }): JSX.Element {
  const fill = STATES.find(entry => entry.state === state)?.fillClassName;
  return (
    <span
      aria-hidden
      className={clsx(
        'size-3 shrink-0 rounded-2xs',
        state === 'unknown' ? 'outline -outline-offset-1 outline-foreground-40' : fill
      )}
    />
  );
}

const shownStates = (stake: StakeCounted): typeof STATES =>
  STATES.filter(({ state }) => stake === 'all' || state !== 'unknown');

/** Where on the page a group's card goes: under it or, near the bottom of the screen, over it */
interface Anchor {
  left: number;
  top: number;
  isOver: boolean;
}

function anchorOf(element: Element): Anchor {
  const { left, top, bottom } = element.getBoundingClientRect();
  const isOver = bottom + CARD_HEIGHT > window.innerHeight && top > CARD_HEIGHT;
  const furthest = document.documentElement.clientWidth - CARD_WIDTH - EDGE;
  return {
    left: Math.max(EDGE, Math.min(left, furthest)) + window.scrollX,
    top: (isOver ? top : bottom) + window.scrollY,
    isOver,
  };
}

/** The shares behind a group's squares, beside it on the page */
function GroupCard({
  group: { share, counts, all, isHidden },
  name,
  stake,
  anchor,
}: {
  group: StakeGroup;
  name: string;
  stake: StakeCounted;
  anchor: Anchor;
}): JSX.Element {
  const blocks = totalCount(counts);
  const points = chancePoints(counts);
  return createPortal(
    <div
      className={clsx(
        'pointer-events-none absolute z-50 w-66 animate-row-new',
        anchor.isOver ? '-translate-y-full pb-2' : 'pt-2'
      )}
      style={{ left: anchor.left, top: anchor.top }}
    >
      <div className="flex flex-col gap-2 rounded-sm bg-surface p-3 text-xs/5 text-foreground-70 shadow-sm outline -outline-offset-1 outline-foreground-15">
        <div>
          <p className="text-sm/5 font-semibold text-foreground">{name}</p>
          <p className="tabular-nums">{formatShare(share)} of stake</p>
        </div>
        {totalCount(all) === 0 ? (
          <p className="text-foreground">No blocks in {BLOCK_WINDOW_HOURS} hours.</p>
        ) : isHidden ? (
          <p className="text-foreground">Can&apos;t tell for {wholeShare(all, 'unknown')} of its blocks.</p>
        ) : (
          <>
            <dl className="flex flex-col gap-0.5">
              {shownStates(stake).map(({ state, label }) => (
                <div key={state} className="flex items-center gap-2 text-sm/5 text-foreground">
                  <SquareKey state={state} />
                  <dt className="grow">{label}</dt>
                  <dd className="tabular-nums">
                    <span className="font-semibold">{wholeShare(counts, state)}</span>
                    {points ? (
                      <span className={clsx('pl-1 text-foreground-70', state !== 'updated' && 'invisible')}>
                        ±{points}
                      </span>
                    ) : null}
                  </dd>
                </div>
              ))}
            </dl>
            <p>
              {stake === 'known' && all.unknown > 0 && `Leaves out ${wholeShare(all, 'unknown')} we can't tell. `}
              By the client version in {blocks === 1
                ? 'one block'
                : `${blocks.toLocaleString('en-US')} blocks`} over {BLOCK_WINDOW_HOURS} hours.
            </p>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}

/** Every counted block as a square, gathered by client or by operator, with each group's shares on hover, tap or focus */
export function StakeSquares({
  blocks,
  groups,
  by,
  stake,
  operatorName,
  isOwner,
  minVersions,
}: {
  blocks: readonly StakeCell[];
  groups: StakeGroup[];
  by: GroupedBy;
  stake: StakeCounted;
  operatorName: (id: string) => string;
  isOwner: (id: string) => boolean;
  minVersions: Readonly<Record<string, string>>;
}): JSX.Element {
  const boxRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef('');
  const [width, setWidth] = useState(0);
  const [firstBy, setFirstBy] = useState<GroupedBy | undefined>(by);
  if (firstBy !== undefined && firstBy !== by) setFirstBy(undefined);
  const [open, setOpen] = useState<{ key: string; anchor: Anchor }>();
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = (): void => setWidth(box.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!open) return;
    const close = (): void => setOpen(undefined);
    const onPointerDown = (event: Event): void => {
      if (!boxRef.current?.contains(event.target as Node)) close();
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  // A place given before the width is known would be travelled from
  const isMeasured = width > 0;
  const pitch = width < NARROW ? 4.5 : 5;
  const layout = useMemo(() => layoutSquares(groups, by, width, pitch), [groups, by, width, pitch]);
  const spots = useMemo(() => placeSquares(blocks, groups, layout, by, pitch), [blocks, groups, layout, by, pitch]);
  const nameOf = (id: string | undefined): string => {
    if (id === undefined) return by === 'client' ? 'Other or unknown' : 'Everyone else';
    return by === 'client' ? formatClientName(id) : operatorName(id);
  };

  return (
    <div
      ref={boxRef}
      className="relative transition-all duration-500 ease-in-out motion-reduce:transition-none"
      style={{ height: isMeasured ? layout.height : undefined }}
    >
      <div className="absolute inset-0 overflow-hidden">
        {isMeasured && (
          <SquaresCanvas blocks={blocks} spots={spots} width={width} height={layout.height} pitch={pitch} />
        )}
      </div>
      <ul key={by}>
        {groups.map((group, index) => {
          const { id, share, counts, all, isHidden } = group;
          const isSilent = totalCount(all) === 0;
          const place = layout.places[index]!;
          const key = `${by}-${id ?? 'rest'}`;
          const name = nameOf(id);
          const version = by === 'client' && id !== undefined ? minVersions[id] : undefined;
          const isOpen = open?.key === key;
          const show = (element: Element): void => {
            const item = element.closest('li');
            if (item) setOpen({ key, anchor: anchorOf(item) });
          };
          const summary = isSilent
            ? 'no blocks'
            : isHidden
              ? "can't tell"
              : shownStates(stake)
                  .map(({ state, label }) => `${wholeShare(counts, state)} ${label.toLowerCase()}`)
                  .join(', ');
          return (
            <li
              key={key}
              onPointerEnter={event => {
                if (event.pointerType === 'mouse') show(event.currentTarget);
              }}
              onPointerLeave={event => event.pointerType === 'mouse' && setOpen(undefined)}
              className={clsx(
                'absolute transition-all duration-500 ease-in-out motion-reduce:transition-none',
                firstBy === undefined && 'motion-safe:animate-label-in'
              )}
              style={isMeasured ? { left: place.x, top: place.y, width: place.width } : undefined}
            >
              <div
                aria-hidden
                className={clsx(
                  'absolute -inset-1.5 rounded-xs bg-foreground-5 transition-opacity duration-150',
                  !isOpen && 'opacity-0'
                )}
              />
              <div className="relative -mr-2.5" style={{ height: LABEL_HEIGHT }}>
                <div className="flex items-center gap-1.5 text-sm/5 font-medium text-foreground">
                  {by === 'client' && id !== undefined && <ClientLogo client={id} size={16} noLink decorative />}
                  {by === 'operator' && id !== undefined ? (
                    <Link
                      {...(isOwner(id)
                        ? ({ to: '/ethereum/entities/$entity', params: { entity: id } } as const)
                        : ({ to: '/ethereum/entities/operator/$operator', params: { operator: id } } as const))}
                      className="truncate hover:underline"
                    >
                      {shortName(name)}
                    </Link>
                  ) : (
                    <span className="truncate">{name}</span>
                  )}
                </div>
                <div className="flex items-baseline gap-2 text-xs/4 whitespace-nowrap text-foreground-70 tabular-nums">
                  {id !== undefined && version && <VersionLink client={id} version={version} />}
                  <span>
                    {formatShare(share)}
                    {by === 'operator' && ' of stake'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                aria-label={`${name}: ${summary}`}
                onPointerDown={event => {
                  pointerRef.current = event.pointerType;
                }}
                onKeyDown={() => {
                  pointerRef.current = '';
                }}
                onClick={event => {
                  if (isOpen && pointerRef.current === 'touch') setOpen(undefined);
                  else show(event.currentTarget);
                }}
                onFocus={event => {
                  if (event.target.matches(':focus-visible')) show(event.target);
                }}
                onBlur={() => setOpen(current => (current?.key === key ? undefined : current))}
                className="relative block w-full cursor-pointer rounded-2xs text-left text-xs/5 text-foreground-70 before:absolute before:-inset-1.5 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                style={{ height: place.height }}
              >
                {isSilent ? 'No blocks' : isHidden && "Can't tell"}
              </button>
              {isOpen && <GroupCard group={group} name={name} stake={stake} anchor={open.anchor} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
