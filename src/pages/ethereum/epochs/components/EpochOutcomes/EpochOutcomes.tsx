import { useEffect, useId, useState, type JSX } from 'react';
import { Link } from '@tanstack/react-router';
import clsx from 'clsx';
import type { FctSlotPayloadOutcome } from '@/api';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Slot } from '@/components/Ethereum/Slot';
import { useNetwork } from '@/hooks/useNetwork';
import { usePayloadOutcomes } from '@/hooks/usePayloadOutcomes';
import { formatSlot } from '@/utils';
import { getForkForSlot, isForkAtOrAfter, SLOTS_PER_EPOCH } from '@/utils/beacon';
import type { EpochOutcomesProps } from './EpochOutcomes.types';

const outcomes = ['Full', 'Empty', 'Missed', 'Unknown', 'Pending'] as const;
type Outcome = (typeof outcomes)[number];

const markStyles: Record<Outcome, string> = {
  Full: 'bg-success',
  Empty: 'border-2 border-warning bg-warning-10',
  Missed: 'bg-danger-10 text-danger',
  Unknown: 'border border-dashed border-muted text-muted',
  Pending: 'bg-muted-20',
};

/** The legend and the links use the same marks, including stripes for missed slots. */
function mark(outcome: Outcome, patternId: string): JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={clsx('grid size-full place-items-center overflow-hidden rounded-xs', markStyles[outcome])}
    >
      {outcome === 'Missed' && (
        <svg className="size-full">
          <rect width="100%" height="100%" fill={`url(#${patternId})`} />
        </svg>
      )}
      {outcome === 'Unknown' && '?'}
    </span>
  );
}

/** Missing records can still arrive. An unknown outcome is a gap in the canonical bids. */
function outcomeOf(row?: FctSlotPayloadOutcome): Outcome {
  if (!row) return 'Pending';
  return outcomes.find(label => label.toLowerCase() === row.payload_outcome) ?? 'Unknown';
}

function details(slot: number, outcome: Outcome, patternId: string, row?: FctSlotPayloadOutcome): JSX.Element {
  return (
    <>
      <span className="flex items-center justify-between gap-4 font-medium">
        <span>
          Slot <Slot slot={slot} noLink />
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3">{mark(outcome, patternId)}</span>
          {outcome}
        </span>
      </span>
      {row?.proposer_validator_index != null && (
        <span className="flex justify-between">
          <span className="text-muted">Proposer</span>#{row.proposer_validator_index}
        </span>
      )}
      {row?.proposal_status === 'orphaned' && <span>Orphaned proposal</span>}
      {(row?.is_self_build || row?.builder_index != null) && (
        <span className="flex justify-between">
          <span className="text-muted">Builder</span>
          {row.is_self_build ? 'Self-built' : `#${row.builder_index}`}
        </span>
      )}
      {row?.ptc_validators != null && (
        <span className="flex justify-between">
          <span className="text-muted">PTC present</span>
          {row.ptc_validators === 0
            ? 'No votes'
            : row.payload_present_votes == null
              ? '—'
              : `${row.payload_present_votes} of ${row.ptc_validators}`}
        </span>
      )}
    </>
  );
}

interface ActiveSlot {
  slot: number;
  below: boolean;
  transform: string;
}

/** Keep the tooltip inside the chart at both ends, including when the strip wraps. */
function placement(slot: number, link: HTMLElement): ActiveSlot {
  const rect = link.getBoundingClientRect();
  const bounds = link.parentElement?.getBoundingClientRect() ?? rect;
  const center = (rect.left + rect.right) / 2;
  // Percentages in translateX refer to the tooltip's own width. Clamp its
  // center offset to the space on either side, keeping the arrow on the link.
  return {
    slot,
    below: rect.top < 248 && window.innerHeight - rect.bottom > 132,
    transform: `translateX(clamp(${bounds.left - center}px, -50%, calc(${bounds.right - center}px - 100%)))`,
  };
}

/** One navigable mark per slot in chronological order, even before finalization. */
export function EpochOutcomes({ startSlot }: EpochOutcomesProps): JSX.Element | null {
  const { currentNetwork } = useNetwork();
  const enabled = isForkAtOrAfter(getForkForSlot(startSlot, currentNetwork), 'gloas');
  const query = usePayloadOutcomes(startSlot, SLOTS_PER_EPOCH, enabled);
  const id = useId();
  const [active, setActive] = useState<ActiveSlot | null>(null);
  const visible = active !== null;
  useEffect(() => {
    if (!visible) return;
    const dismiss = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setActive(null);
    };
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, [visible]);
  if (!enabled) return null;

  const rows = new Map(query.data?.map(row => [row.slot, row]));
  const slots = Array.from({ length: SLOTS_PER_EPOCH }, (_, i) => {
    const slot = startSlot + i;
    const row = rows.get(slot);
    return { slot, row, outcome: outcomeOf(row) };
  });
  return (
    <Card className="mt-4" allowContentOverflow>
      <div className="@container">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
          <h3 className="text-sm/6 font-semibold text-foreground">Final slot outcomes</h3>
          {!query.isError && rows.size > 0 && (
            <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs tabular-nums">
              {outcomes.map(label => {
                const count = slots.filter(s => s.outcome === label).length;
                if (!count && (label === 'Unknown' || label === 'Pending')) return null;
                return (
                  <li key={label} className="flex items-center gap-1.5">
                    <span className="size-3">{mark(label, id)}</span>
                    <span className="text-muted">{label}</span>
                    <span className="font-semibold text-foreground">{count}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {query.isLoading ? (
          <LoadingContainer className="h-60 rounded-sm @lg:h-28 @4xl:h-14" />
        ) : query.isError ? (
          <p role="alert">Couldn’t load slot outcomes.</p>
        ) : !rows.size ? (
          <p className="text-sm text-muted">No finalized outcomes for this epoch yet.</p>
        ) : (
          <>
            <svg className="absolute size-0" aria-hidden="true">
              <defs>
                <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
                  <path d="M1 0V6" className="stroke-danger" strokeWidth="2" />
                </pattern>
              </defs>
            </svg>
            <div className="grid grid-cols-8 gap-x-1 gap-y-8 pb-6 @lg:grid-cols-16 @4xl:grid-cols-32">
              {slots.map(({ slot, row, outcome }, index) => {
                const open = active?.slot === slot;
                const show = (target: HTMLElement): void => setActive(placement(slot, target));
                const first = index % 8 === 0;
                const last = index % 8 === 7;
                return (
                  <Link
                    key={slot}
                    to="/ethereum/slots/$slot"
                    params={{ slot: String(slot) }}
                    aria-label={`Slot ${formatSlot(slot)}, ${outcome}`}
                    aria-describedby={open ? `${id}-tip` : undefined}
                    onMouseEnter={event => show(event.currentTarget)}
                    onMouseLeave={() => setActive(null)}
                    onFocus={event => show(event.currentTarget)}
                    onBlur={() => setActive(null)}
                    className={clsx(
                      'relative h-10 rounded-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground @4xl:h-8',
                      open && 'z-20 outline-2 outline-offset-2 outline-foreground'
                    )}
                  >
                    {mark(outcome, id)}
                    {(first || last) && (
                      <span
                        aria-hidden="true"
                        className={clsx(
                          'absolute top-full mt-1.5 text-xs text-muted tabular-nums',
                          first ? 'left-0' : 'right-0',
                          last && index % 16 === 7 && '@lg:hidden',
                          last && index !== SLOTS_PER_EPOCH - 1 && '@4xl:hidden'
                        )}
                      >
                        <Slot slot={slot} noLink />
                      </span>
                    )}
                    {open && (
                      <>
                        <span
                          role="tooltip"
                          style={{ transform: active.transform }}
                          id={`${id}-tip`}
                          className={clsx(
                            'pointer-events-none absolute left-1/2 flex w-56 flex-col gap-1 rounded-sm border border-border bg-surface p-3 text-xs/5 text-foreground tabular-nums shadow-lg',
                            active.below ? 'top-full mt-2' : 'bottom-full mb-2'
                          )}
                        >
                          {details(slot, outcome, id, row)}
                        </span>
                        <span
                          aria-hidden="true"
                          className={clsx(
                            'pointer-events-none absolute left-1/2 size-2.5 -translate-x-1/2 rotate-45 border-border bg-surface',
                            active.below ? 'top-full mt-1 border-t border-l' : 'bottom-full mb-1 border-r border-b'
                          )}
                        />
                      </>
                    )}
                  </Link>
                );
              })}
            </div>
          </>
        )}
      </div>
    </Card>
  );
}
