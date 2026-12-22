import { useState, type JSX, type KeyboardEvent, type PointerEvent } from 'react';
import clsx from 'clsx';

import { THRESHOLDS } from '@/pages/ethereum/pqai/orbit/constants';
import { percent } from '@/pages/ethereum/pqai/orbit/utils/format';

import { CoreLines } from '@/pages/ethereum/pqai/simulator/components/CoreLines';
import type { CoreRunsProps } from './CoreRuns.types';

/** Rows Page Up and Page Down move by */
const PAGE = 20;
/** Stands for everyone not named, in the legend */
const REST = -1;

/**
 * The core as one bar per run under today's bar, on one scale with ⅓, ½ and ⅔ marked down through all of them. Each
 * bar runs from its largest holder to its smallest, so the holder a mark falls in is the one that passes it. Pointing
 * at a line, or moving through them with the arrow keys, reads out that run.
 */
export function CoreRuns({
  todayLabel,
  todayNeeded,
  today,
  label,
  lines,
  facts,
  needed,
  middle,
  pinned,
  names,
  legend,
  colors,
  restColor,
  activeColor,
  picked,
}: CoreRunsProps): JSX.Element {
  const [activeRow, setActiveRow] = useState<number | null>(null);
  const row = activeRow === null ? null : Math.min(activeRow, lines.length - 1);
  const active = row === null ? undefined : lines[row];

  const onPointer = (event: PointerEvent<HTMLDivElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = Math.floor(((event.clientY - box.top) / box.height) * lines.length);
    setActiveRow(Math.max(0, Math.min(lines.length - 1, at)));
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    const from = row ?? -1;
    const to = {
      ArrowDown: from + 1,
      ArrowRight: from + 1,
      ArrowUp: from - 1,
      ArrowLeft: from - 1,
      PageDown: from + PAGE,
      PageUp: from - PAGE,
      Home: 0,
      End: lines.length - 1,
    }[event.key];
    if (event.key === 'Escape') setActiveRow(null);
    if (to === undefined) return;
    event.preventDefault();
    setActiveRow(Math.max(0, Math.min(lines.length - 1, to)));
  };

  const counts = active ? (facts[active.run]?.needed ?? []) : needed;
  const shares = active ? active.shares : middle;
  const spoken = active
    ? `Run ${(row ?? 0) + 1} of ${lines.length}: ${active.order
        .slice(0, 3)
        .map(k => `${names[k]} ${percent(active.shares[k] ?? 0, 0)}`)
        .join(', ')}. ${THRESHOLDS.map((t, i) => `${t.power}: ${counts[i] ?? 'none'}`).join(', ')}`
    : `${lines.length} runs`;

  return (
    <div className="flex flex-col gap-4">
      <div className="relative pt-6">
        {THRESHOLDS.map(t => (
          <div
            key={t.id}
            className="pointer-events-none absolute inset-y-0 z-10 border-l border-dashed border-foreground"
            style={{ left: `${t.share * 100}%` }}
          >
            <span className="absolute top-0 left-1.5 text-xs/4 whitespace-nowrap text-foreground">
              <span className="font-semibold">{t.label}</span>
              <span className="hidden text-muted md:inline"> {t.power}</span>
            </span>
          </div>
        ))}

        <Caption label={todayLabel} counts={todayNeeded} />
        <div className="flex h-10 overflow-hidden rounded-xs" style={{ backgroundColor: restColor }}>
          {today.order.map(k => (
            <span
              key={k}
              title={names[k]}
              className="border-r border-surface"
              style={{ width: `${(today.shares[k] ?? 0) * 100}%`, backgroundColor: colors[k] }}
            />
          ))}
        </div>

        {pinned && (
          <>
            <Caption label={pinned.label} counts={pinned.needed} className="mt-4" />
            <CoreLines
              lines={pinned.lines}
              colors={colors}
              restColor={restColor}
              picked={null}
              activeRow={null}
              activeColor={activeColor}
              className="block h-25 w-full rounded-xs"
            />
          </>
        )}

        <Caption label={label} counts={counts} className="mt-4" />
        <div
          role="slider"
          tabIndex={0}
          aria-label="Runs of the simulation"
          aria-valuemin={1}
          aria-valuemax={lines.length}
          aria-valuenow={(row ?? 0) + 1}
          aria-valuetext={spoken}
          aria-orientation="vertical"
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={event => event.pointerType === 'mouse' && setActiveRow(null)}
          onBlur={() => setActiveRow(null)}
          onKeyDown={onKeyDown}
          className="cursor-crosshair touch-pan-y rounded-xs focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          <CoreLines
            lines={lines}
            colors={colors}
            restColor={restColor}
            picked={picked}
            activeRow={row}
            activeColor={activeColor}
            className="block h-75 w-full rounded-xs sm:h-100"
          />
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:gap-5">
        <span className="w-24 shrink-0 text-sm text-muted tabular-nums">
          {active ? `Run ${(row ?? 0) + 1}` : 'Middle value'}
        </span>
        <dl className="flex flex-wrap gap-x-5 gap-y-1.5">
          {[...legend, REST].map(k => (
            <div key={k} className="flex items-center gap-1.5 text-sm">
              <dt className="flex items-center gap-1.5 text-foreground">
                <span className="size-3 rounded-xs" style={{ backgroundColor: colors[k] ?? restColor }} />
                {names[k] ?? 'Everyone else'}
              </dt>
              <dd className="w-8 text-muted tabular-nums">
                {percent(
                  k === REST ? 1 - legend.reduce((sum, own) => sum + (shares[own] ?? 0), 0) : (shares[k] ?? 0),
                  0
                )}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

/** A bar's name, and beside each mark how many holders it takes to pass it. On a phone the name gets its own line */
function Caption({
  label,
  counts,
  className,
}: {
  label: string;
  counts: Array<number | null>;
  className?: string;
}): JSX.Element {
  return (
    <div className={clsx('relative mb-1 pb-4 text-xs/4 md:pb-0', className)}>
      <span className="relative z-20 bg-surface pr-1.5 text-muted">{label}</span>
      {THRESHOLDS.map((t, i) => (
        <span
          key={t.id}
          className="absolute bottom-0 pl-1.5 font-semibold whitespace-nowrap text-foreground tabular-nums"
          style={{ left: `${t.share * 100}%` }}
        >
          <span className="sr-only">{t.power}: </span>
          {counts[i] ?? 'None'}
          <span className="hidden sm:inline"> {counts[i] === 1 ? 'holder' : 'holders'}</span>
        </span>
      ))}
    </div>
  );
}
