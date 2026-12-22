import type { JSX, ReactNode } from 'react';
import clsx from 'clsx';

import { ClientLogo } from '@/components/Ethereum/ClientLogo';
import { Slot } from '@/components/Ethereum/Slot';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { useBounds } from '@/hooks/useBounds';
import { useFirstBlock, type FirstBlock } from '@/pages/ethereum/forks/hooks/useFirstBlock';
import {
  VOTE_BIN_MS,
  headsByClient,
  medianArrival,
  voteBins,
  type VoteBin,
} from '@/pages/ethereum/forks/utils/first-block';
import { SECONDS_PER_SLOT } from '@/utils/beacon';
import { formatShare } from '@/utils/number';

const TITLE = 'The first block';
const SLOT_MS = SECONDS_PER_SLOT * 1000;
/** The chart runs half a slot past the block's own, where slower nodes catch up */
const CHART_MS = 1.5 * SLOT_MS;
const VOTES_DUE_MS = 3000;
const TICKS = [0, 3, 6, 9, 12, 15, 18];

const at = (ms: number): string => `${(ms / CHART_MS) * 100}%`;

/** The fills of the votes for the first block and for an earlier one: neutral ink, so the exception carries the colour */
const FIRST_BLOCK = 'bg-foreground';
const EARLIER_BLOCK = 'bg-warning';

/** How a share of the slot's validators voted, with the fill its votes have in the timeline below */
function VoteShare({
  term,
  votes,
  of,
  swatch,
}: {
  term: string;
  votes: number;
  of: number;
  swatch?: string;
}): JSX.Element {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-xs text-muted">
        {swatch && <span aria-hidden className={clsx('size-2.5 shrink-0 rounded-2xs', swatch)} />}
        {term}
      </dt>
      <dd className="flex flex-col tabular-nums">
        <span className="text-sm font-semibold text-foreground">{formatShare(votes / of)}</span>
        <span className="text-xs text-muted">
          {votes.toLocaleString()} of {of.toLocaleString()}
        </span>
      </dd>
    </div>
  );
}

function VoteShares({ votes, votesBefore }: Pick<FirstBlock, 'votes' | 'votesBefore'>): JSX.Element | null {
  const due = votes?.votes_max;
  if (!due) return null;
  const forBlock = votes.votes_head ?? 0;
  const forOther = votes.votes_other ?? 0;
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <VoteShare term="Voted for it" votes={forBlock} of={due} swatch={FIRST_BLOCK} />
      <VoteShare term="Voted for an earlier block" votes={forOther} of={due} swatch={EARLIER_BLOCK} />
      <VoteShare term="No vote on chain" votes={Math.max(0, due - forBlock - forOther)} of={due} />
      {votesBefore?.votes_max && votesBefore.votes_head != null && (
        <VoteShare term="Right vote, slot before" votes={votesBefore.votes_head} of={votesBefore.votes_max} />
      )}
    </dl>
  );
}

/** Bars of the votes first seen in each part of the slot */
function VoteBars({ bins, max }: { bins: VoteBin[]; max: number }): JSX.Element {
  return (
    <div className="relative h-32">
      {bins.map(bin => (
        <span
          key={bin.from}
          title={`${bin.block.toLocaleString()} for the first block, ${bin.other.toLocaleString()} for an earlier one`}
          className="absolute inset-y-0 flex flex-col justify-end sm:pr-px"
          style={{ left: at(bin.from), width: at(VOTE_BIN_MS) }}
        >
          <span className={EARLIER_BLOCK} style={{ height: `${(bin.other / max) * 100}%` }} />
          <span className={FIRST_BLOCK} style={{ height: `${(bin.block / max) * 100}%` }} />
        </span>
      ))}
    </div>
  );
}

/** A row of the timeline: its label, the slot's time across the middle, and a note at the end */
function Lane({
  label,
  note,
  className,
  children,
}: {
  label?: ReactNode;
  note?: string;
  className?: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <div className={clsx('flex gap-2', className)}>
      <span className="flex w-24 shrink-0 items-center gap-2 text-xs text-muted">{label}</span>
      <div className="relative flex-1">{children}</div>
      <span className="flex w-12 shrink-0 items-center text-xs whitespace-nowrap text-muted tabular-nums">{note}</span>
    </div>
  );
}

function Timeline({ block }: { block: FirstBlock }): JSX.Element {
  const bins = voteBins(block.votesSeen, block.blockRoot, SLOT_MS);
  const maxVotes = Math.max(1, ...bins.map(b => b.block + b.other));
  return (
    <div className="flex flex-col gap-3">
      <div>
        <Lane className="h-5 text-xs whitespace-nowrap text-muted">
          <span className="absolute" style={{ left: at(VOTES_DUE_MS) }}>
            Votes due
          </span>
          <span className="absolute" style={{ left: at(SLOT_MS) }}>
            Next slot
          </span>
        </Lane>
        <div className="relative">
          <Lane className="absolute inset-0">
            <span className="absolute inset-y-0 right-0 bg-foreground-5" style={{ left: at(SLOT_MS) }} />
            <span
              className="absolute inset-y-0 border-l border-dashed border-foreground"
              style={{ left: at(VOTES_DUE_MS) }}
            />
          </Lane>
          <Lane
            label={
              <span>
                Votes seen per {VOTE_BIN_MS} ms
                <span className="mt-1 block text-foreground tabular-nums">Peak {maxVotes.toLocaleString()}</span>
              </span>
            }
            className="relative"
          >
            <VoteBars bins={bins} max={maxVotes} />
          </Lane>
          <Lane
            label={
              <>
                <span aria-hidden className="size-2 shrink-0 rotate-45 bg-primary" />
                Block is head
              </>
            }
            className="relative h-7 border-t border-border"
          >
            {null}
          </Lane>
          {headsByClient(block.heads).map(({ client, heads }) => {
            const later = heads.filter(head => head.ms > CHART_MS).length;
            return (
              <Lane
                key={client}
                className="relative h-7 border-t border-border"
                label={
                  <>
                    <ClientLogo client={client} size={16} noLink decorative />
                    <span className="text-foreground capitalize">{client}</span>
                  </>
                }
                note={later > 0 ? `+${later} later` : undefined}
              >
                {heads
                  .filter(head => head.ms <= CHART_MS)
                  .map(({ node, ms }) => (
                    <span
                      key={node}
                      title={`${(ms / 1000).toFixed(1)} s`}
                      className="absolute top-1/2 size-2 -translate-1/2 rotate-45 bg-primary"
                      style={{ left: at(ms) }}
                    />
                  ))}
              </Lane>
            );
          })}
        </div>
        <Lane label="Seconds" className="h-6 border-t border-border text-xs text-muted tabular-nums">
          {TICKS.map(s => (
            <span key={s} className="absolute top-1 -translate-x-1/2" style={{ left: at(s * 1000) }}>
              {s}
            </span>
          ))}
        </Lane>
      </div>
    </div>
  );
}

/**
 * How the network took the first Gloas block: its slot's votes, when nodes saw them, and when each node took the block
 * as head. Renders nothing on a network without slot outcomes, or before the block is in them.
 */
export function ForkFirstBlock({ forkTime }: { forkTime: number }): JSX.Element | null {
  const covered = !!useBounds().data?.fct_slot_payload_outcome;
  return covered ? <FirstBlockCard forkTime={forkTime} /> : null;
}

function FirstBlockCard({ forkTime }: { forkTime: number }): JSX.Element | null {
  const { data: block, isLoading, error } = useFirstBlock(forkTime);
  if (error) {
    return (
      <Card title={TITLE}>
        <Alert variant="error" title="Could not load the first block" description={error.message} />
      </Card>
    );
  }
  if (isLoading) {
    return (
      <Card title={TITLE}>
        <LoadingContainer className="h-100" />
      </Card>
    );
  }
  if (!block) return null;
  const arrival = medianArrival(block.arrivals);
  return (
    <Card
      title={TITLE}
      subtitle={
        <>
          Slot <Slot slot={block.slot} />
          {arrival !== null && `, seen by the median beacon node at ${(arrival / 1000).toFixed(1)} s`}
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <VoteShares votes={block.votes} votesBefore={block.votesBefore} />
        <Timeline block={block} />
      </div>
    </Card>
  );
}
