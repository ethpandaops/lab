import type { JSX } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { FctBlockPayloadBid, FctSlotPayloadOutcome } from '@/api';
import { dimBuilderServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { MiniStat } from '@/components/DataDisplay/MiniStat';
import { Badge } from '@/components/Elements/Badge';
import { outcomeAt, usePayloadOutcomes } from '@/hooks/usePayloadOutcomes';
import { useNetwork } from '@/hooks/useNetwork';
import { operatorName, operatorsOf } from '@/pages/ethereum/consensus/builders/utils/builders';
import { getForkForSlot, isForkAtOrAfter, slotToTimestamp } from '@/utils/beacon';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';
import { toUtcDate } from '@/utils/time';
import { derivePayloadStatus, formatWeiAsEth, PAYLOAD_OUTCOME_COLORS, type PayloadStatus } from '@/utils/epbs';
import { useSlotPayloadData } from '@/pages/ethereum/slots/hooks/useSlotPayloadData';
import type { SlotPayloadCardProps } from './SlotPayloadCard.types';

const STATUS_LABELS: Record<PayloadStatus, string> = {
  payload_present: 'PTC voted present',
  payload_late: 'PTC voted absent',
  payload_withheld: 'No payload observed',
  pending: 'Awaiting data',
};

const STATUS_COLORS: Record<PayloadStatus, 'green' | 'orange' | 'red' | 'gray'> = {
  payload_present: 'green',
  payload_late: 'orange',
  payload_withheld: 'red',
  pending: 'gray',
};

/** Votes out of the PTC votes they belong to; NULL when the PTC table has no row for the block */
function voteStat(label: string, votes: number | null | undefined, of: number | null | undefined): JSX.Element {
  if (votes == null || of == null) return <MiniStat label={label} value="—" />;
  return (
    <MiniStat
      label={label}
      value={votes.toLocaleString()}
      secondaryText={of === 0 ? 'No votes included' : `of ${of.toLocaleString()}`}
    />
  );
}

/**
 * The slot's builder. The outcome table says whether it was a self-build; before its row exists, only a builder index
 * above 0 is shown, since self-builds also record 0 and a builder index is not a validator index.
 */
function builderBadge(
  outcome: FctSlotPayloadOutcome | undefined,
  bid: FctBlockPayloadBid | undefined,
  name: string | undefined
): JSX.Element | null {
  if (outcome?.is_self_build) return <Badge color="blue">Self-built</Badge>;
  const builder = outcome ? outcome.builder_index : bid?.builder_index || undefined;
  return builder != null ? <Badge color="purple">{name ?? `Builder #${builder}`}</Badge> : null;
}

/**
 * SlotPayloadCard - The gloas (ePBS) payload lifecycle for a slot.
 *
 * Shows the slot's final outcome and the PTC votes its child block included, then what Xatu sentries observed: when
 * they first saw the revealed payload envelope, when it became fully available, and the PTC votes on the wire.
 * Renders nothing before gloas.
 */
export function SlotPayloadCard({ slot, hasBlock }: SlotPayloadCardProps): JSX.Element | null {
  const { currentNetwork } = useNetwork();
  const fork = getForkForSlot(slot, currentNetwork);
  const isGloas = isForkAtOrAfter(fork, 'gloas');

  const { data, isLoading } = useSlotPayloadData(slot, isGloas);
  const final = usePayloadOutcomes(slot, 1, isGloas);
  const outcome = final.outcomes.get(slot);
  const builderIndex = (outcome ? outcome.builder_index : data.bid?.builder_index || undefined) ?? undefined;
  const builders = useQuery({
    ...dimBuilderServiceListOptions({ query: { builder_index_eq: builderIndex, page_size: 100 } }),
    enabled: isGloas && builderIndex != null && !outcome?.is_self_build,
    retry: GLAMSTERDAM_RETRY,
  });
  const builderName =
    builders.data?.dim_builder?.length && currentNetwork
      ? operatorName(
          operatorsOf(
            builders.data.dim_builder,
            currentNetwork.genesis_time
          )({
            builder_index: builderIndex,
            is_self_build: false,
            day_start_date: toUtcDate(slotToTimestamp(slot, currentNetwork.genesis_time)),
          })
        )
      : undefined;
  if (!isGloas) {
    return null;
  }

  const { bid, payloadFirstSeen, payloadAvailable, ptcVote } = data;
  const { status, firstSeenMs, seenByNodes, presentVotes, ptcVotesSeen } = derivePayloadStatus({
    hasBlock,
    payloadFirstSeen,
    ptcVote,
  });

  const hasFinal = final.state !== 'missing';
  const finalLabel = outcomeAt(final, slot);
  const builder = builderBadge(outcome, bid, builderName);
  const bidEth = formatWeiAsEth(bid?.value);
  const firstAvailableMs =
    payloadAvailable.length > 0
      ? Math.min(...payloadAvailable.map(node => node.available_slot_start_diff ?? Number.POSITIVE_INFINITY))
      : undefined;
  const presentPercentage = ptcVotesSeen > 0 ? (presentVotes / ptcVotesSeen) * 100 : undefined;
  const blobVotes = ptcVote?.blob_data_available_votes;
  const winningBid = (
    <MiniStat
      label="Winning bid"
      value={bidEth !== undefined ? `${bidEth} ETH` : '—'}
      secondaryText={bid?.blob_kzg_commitment_count ? `${bid.blob_kzg_commitment_count} blobs` : undefined}
    />
  );
  const ms = (value: number | undefined): string =>
    value !== undefined && Number.isFinite(value) ? `${value} ms` : '—';

  return (
    <PopoutCard title="Payload" anchorId="slot-payload">
      {() => (
        <div className="flex flex-col gap-8">
          {hasFinal && (
            <section className="flex flex-col gap-4">
              <h3 className="text-sm font-semibold text-foreground">Final outcome</h3>
              {final.state === 'loading' ? (
                <LoadingContainer className="h-24 rounded-xs" />
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    {final.state === 'error' ? (
                      <Badge color="red" variant="border">
                        Could not load
                      </Badge>
                    ) : (
                      finalLabel && <Badge color={PAYLOAD_OUTCOME_COLORS[finalLabel]}>{finalLabel}</Badge>
                    )}
                    {builder}
                  </div>
                  <div className="grid grid-cols-2 items-start gap-4 lg:grid-cols-4">
                    {winningBid}
                    {voteStat('Voted present', outcome?.payload_present_votes, outcome?.ptc_validators)}
                    {voteStat('Voted blobs available', outcome?.blob_data_available_votes, outcome?.ptc_validators)}
                  </div>
                </>
              )}
            </section>
          )}
          <section className="flex flex-col gap-4">
            {hasFinal ? (
              <h3 className="text-sm font-semibold text-foreground">Observed by Xatu</h3>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <Badge color={STATUS_COLORS[isLoading ? 'pending' : status]}>
                  {status === 'payload_present' && !ptcVotesSeen
                    ? 'Payload observed'
                    : STATUS_LABELS[isLoading ? 'pending' : status]}
                </Badge>
                {builder}
              </div>
            )}
            <div className="grid grid-cols-2 items-start gap-4 lg:grid-cols-4">
              {!hasFinal && winningBid}
              <MiniStat
                label="Payload first seen"
                value={ms(firstSeenMs)}
                secondaryText={seenByNodes > 0 ? `${seenByNodes} Xatu nodes` : undefined}
              />
              <MiniStat
                label="Verified available"
                value={ms(firstAvailableMs)}
                secondaryText={payloadAvailable.length > 0 ? `${payloadAvailable.length} Xatu nodes` : undefined}
              />
              <MiniStat
                label="Present votes seen"
                value={ptcVotesSeen > 0 ? presentVotes.toLocaleString() : '—'}
                secondaryText={ptcVotesSeen > 0 ? `of ${ptcVotesSeen.toLocaleString()}` : undefined}
                percentage={presentPercentage}
              />
              <MiniStat
                label="Blob votes seen"
                value={ptcVotesSeen > 0 && blobVotes !== undefined ? blobVotes.toLocaleString() : '—'}
                secondaryText={
                  ptcVotesSeen > 0 && blobVotes !== undefined ? `of ${ptcVotesSeen.toLocaleString()}` : undefined
                }
              />
            </div>
          </section>
        </div>
      )}
    </PopoutCard>
  );
}
