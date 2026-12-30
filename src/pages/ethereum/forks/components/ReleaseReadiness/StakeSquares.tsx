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
  type StateCounts,
} from '@/pages/ethereum/forks/utils/required-releases';
import type { GroupedBy, StakeCell, StakeGroup } from '@/pages/ethereum/forks/utils/stake-groups';
import { formatClientName } from '@/utils/graffiti';
import { formatShare } from '@/utils/number';
import { layoutSquares, LABEL_HEIGHT, placeSquares } from './squares';
import { SquaresCanvas } from './SquaresCanvas';
import { STATES } from './states';
import { VersionLink } from './VersionLink';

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

/** The state's whole percentage, rounded so that the three add up to 100 */
function shareOf(counts: StateCounts, state: ReleaseState): string {
  const exact = STATES.map(entry => ({
    state: entry.state,
    percent: (counts[entry.state] / totalCount(counts)) * 100,
  }));
  const missing = 100 - exact.reduce((sum, { percent }) => sum + Math.floor(percent), 0);
  const raised = [...exact].sort((a, b) => (b.percent % 1) - (a.percent % 1)).slice(0, missing);
  const percent = (counts[state] / totalCount(counts)) * 100;
  const whole = Math.floor(percent) + (raised.some(entry => entry.state === state) ? 1 : 0);
  return whole === 0 && percent > 0 ? '<1%' : `${whole}%`;
}

/** The shares behind a group's squares, under the group or, near the bottom of the screen, over it */
function GroupCard({
  group: { share, counts, all, isHidden },
  name,
  stake,
  anchor,
}: {
  group: StakeGroup;
  name: string;
  stake: StakeCounted;
  anchor: DOMRect;
}): JSX.Element {
  const isOver = anchor.bottom + CARD_HEIGHT > window.innerHeight && anchor.top > CARD_HEIGHT;
  const left = Math.max(EDGE, Math.min(anchor.left, document.documentElement.clientWidth - CARD_WIDTH - EDGE));
  const blocks = totalCount(counts);
  return createPortal(
    <div
      className={clsx(
        'pointer-events-none absolute z-50 w-66 animate-row-new',
        isOver ? '-translate-y-full pb-2' : 'pt-2'
      )}
      style={{ left: left + window.scrollX, top: (isOver ? anchor.top : anchor.bottom) + window.scrollY }}
    >
      <div className="flex flex-col gap-2 rounded-sm bg-surface p-3 text-xs/5 text-foreground-70 shadow-sm outline -outline-offset-1 outline-foreground-15">
        <div>
          <p className="text-sm/5 font-semibold text-foreground">{name}</p>
          <p className="tabular-nums">{formatShare(share)} of stake</p>
        </div>
        {isHidden ? (
          <p className="text-foreground">Can&apos;t tell. {shareOf(all, 'unknown')} of its blocks hide the version.</p>
        ) : (
          <>
            <dl className="flex flex-col gap-0.5">
              {shownStates(stake).map(({ state, label }) => (
                <div key={state} className="flex items-center gap-2 text-sm/5 text-foreground">
                  <SquareKey state={state} />
                  <dt className="grow">{label}</dt>
                  <dd className="font-semibold tabular-nums">{shareOf(counts, state)}</dd>
                </div>
              ))}
            </dl>
            <p>
              {stake === 'known' && all.unknown > 0 && `Leaves out ${shareOf(all, 'unknown')} we can't tell. `}
              {blocks.toLocaleString('en-US')} {blocks === 1 ? 'block' : 'blocks'} in {BLOCK_WINDOW_HOURS} hours, one
              square each.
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
  minVersions,
}: {
  blocks: readonly StakeCell[];
  groups: StakeGroup[];
  by: GroupedBy;
  stake: StakeCounted;
  operatorName: (id: string) => string;
  minVersions: Readonly<Record<string, string>>;
}): JSX.Element {
  const boxRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef('');
  const [width, setWidth] = useState(0);
  const [firstBy, setFirstBy] = useState<GroupedBy | undefined>(by);
  if (firstBy !== undefined && firstBy !== by) setFirstBy(undefined);
  const [open, setOpen] = useState<{ key: string; anchor: DOMRect }>();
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

  const pitch = width < NARROW ? 4.5 : 5;
  const layout = useMemo(() => layoutSquares(groups, by, width, pitch), [groups, by, width, pitch]);
  const spots = useMemo(() => placeSquares(blocks, groups, layout, by, pitch), [blocks, groups, layout, by, pitch]);
  const nameOf = (id: string | undefined): string => {
    if (id === undefined) return 'Other or unknown';
    return by === 'client' ? formatClientName(id) : operatorName(id);
  };

  return (
    <div
      ref={boxRef}
      className="relative transition-all duration-500 ease-in-out motion-reduce:transition-none"
      style={{ height: layout.height }}
    >
      <div className="absolute inset-0 overflow-hidden">
        {width > 0 && (
          <SquaresCanvas blocks={blocks} spots={spots} width={width} height={layout.height} pitch={pitch} />
        )}
      </div>
      <ul key={by}>
        {groups.map((group, index) => {
          const { id, share, counts, isHidden } = group;
          const place = layout.places[index]!;
          const key = `${by}-${id ?? 'rest'}`;
          const name = nameOf(id);
          const version = by === 'client' && id !== undefined ? minVersions[id] : undefined;
          const isOpen = open?.key === key;
          const show = (element: Element): void => {
            const item = element.closest('li');
            if (item) setOpen({ key, anchor: item.getBoundingClientRect() });
          };
          const summary = isHidden
            ? "can't tell"
            : shownStates(stake)
                .map(({ state, label }) => `${shareOf(counts, state)} ${label.toLowerCase()}`)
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
              style={{ left: place.x, top: place.y, width: place.width }}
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
                      to="/ethereum/entities/operator/$operator"
                      params={{ operator: id }}
                      className="truncate hover:underline"
                    >
                      {name.replace(/ \(formerly .*\)$/, '')}
                    </Link>
                  ) : (
                    <span className="truncate">{name}</span>
                  )}
                </div>
                <div className="flex items-baseline gap-2 text-xs/4 whitespace-nowrap text-foreground-70 tabular-nums">
                  {id !== undefined && version && <VersionLink client={id} version={version} />}
                  <span>{formatShare(share)}</span>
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
                {isHidden && "Can't tell"}
              </button>
              {isOpen && <GroupCard group={group} name={name} stake={stake} anchor={open.anchor} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
