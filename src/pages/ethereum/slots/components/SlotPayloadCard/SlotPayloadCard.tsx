import type { JSX } from 'react';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { MiniStat } from '@/components/DataDisplay/MiniStat';
import { Badge } from '@/components/Elements/Badge';
import { usePayloadOutcomes } from '@/hooks/usePayloadOutcomes';
import { useNetwork } from '@/hooks/useNetwork';
import { getForkForSlot, isForkAtOrAfter } from '@/utils/beacon';
import { derivePayloadStatus, isSelfBuiltPayload, formatWeiAsEth, type PayloadStatus } from '@/utils/epbs';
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

/**
 * SlotPayloadCard - The gloas (ePBS) payload lifecycle for a slot.
 *
 * Shows the winning builder bid committed in the block, when sentries first
 * saw the revealed payload envelope, when it became fully available, and the
 * Payload Timeliness Committee's verdict. Renders nothing before gloas.
 */
export function SlotPayloadCard({ slot, proposerIndex, hasBlock }: SlotPayloadCardProps): JSX.Element | null {
  const { currentNetwork } = useNetwork();
  const fork = getForkForSlot(slot, currentNetwork);
  const isGloas = isForkAtOrAfter(fork, 'gloas');

  const { data, isLoading } = useSlotPayloadData(slot, isGloas);

  const result = usePayloadOutcomes(slot, 1, isGloas);
  const outcome = result.isError ? undefined : result.data?.[0];
  if (!isGloas) {
    return null;
  }

  const { bid, payloadFirstSeen, payloadAvailable, ptcVote } = data;
  const { status, firstSeenMs, seenByNodes, presentVotes, ptcVotesSeen } = derivePayloadStatus({
    hasBlock,
    payloadFirstSeen,
    ptcVote,
  });

  const selfBuilt = outcome?.is_self_build ?? isSelfBuiltPayload(bid, proposerIndex);
  const builder = outcome?.builder_index ?? bid?.builder_index;
  const bidEth = formatWeiAsEth(bid?.value);
  const firstAvailableMs =
    payloadAvailable.length > 0
      ? Math.min(...payloadAvailable.map(node => node.available_slot_start_diff ?? Number.POSITIVE_INFINITY))
      : undefined;
  const presentPercentage = ptcVotesSeen > 0 ? (presentVotes / ptcVotesSeen) * 100 : undefined;
  const blobVotes = ptcVote?.blob_data_available_votes;

  return (
    <PopoutCard title="Payload" anchorId="slot-payload">
      {() => (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge color={STATUS_COLORS[isLoading ? 'pending' : status]}>
              {status === 'payload_present' && !ptcVotesSeen
                ? 'Payload observed'
                : STATUS_LABELS[isLoading ? 'pending' : status]}
            </Badge>
            {selfBuilt && <Badge color="blue">Self-built</Badge>}
            {builder != null && !selfBuilt && <Badge color="purple">Builder #{builder}</Badge>}
          </div>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <MiniStat
              label="Final outcome"
              value={
                result.isError
                  ? 'Unavailable'
                  : (outcome?.payload_outcome ?? (result.isLoading ? 'Loading…' : 'Pending'))
              }
            />
            <MiniStat label="Included PTC votes" value={outcome?.ptc_validators ?? '—'} />
            <MiniStat label="Voted present" value={outcome?.payload_present_votes ?? '—'} />
            <MiniStat label="Voted blobs available" value={outcome?.blob_data_available_votes ?? '—'} />
          </div>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <MiniStat
              label="Winning bid"
              value={bidEth !== undefined ? `${bidEth} ETH` : '—'}
              secondaryText={bid?.blob_kzg_commitment_count ? `${bid.blob_kzg_commitment_count} blobs` : undefined}
            />
            <MiniStat
              label="Payload first seen"
              value={firstSeenMs !== undefined && Number.isFinite(firstSeenMs) ? `${firstSeenMs}ms` : '—'}
              secondaryText={seenByNodes > 0 ? `${seenByNodes} Xatu nodes` : undefined}
            />
            <MiniStat
              label="Verified available"
              value={
                firstAvailableMs !== undefined && Number.isFinite(firstAvailableMs) ? `${firstAvailableMs}ms` : '—'
              }
              secondaryText={payloadAvailable.length > 0 ? `${payloadAvailable.length} Xatu nodes` : undefined}
            />
            <MiniStat
              label="Observed present votes"
              value={ptcVotesSeen > 0 ? presentVotes.toLocaleString() : '—'}
              secondaryText={
                ptcVotesSeen > 0
                  ? `/ ${ptcVotesSeen.toLocaleString()} seen${blobVotes !== undefined ? `, ${blobVotes.toLocaleString()} blob-available` : ''}`
                  : undefined
              }
              percentage={presentPercentage}
            />
          </div>
        </div>
      )}
    </PopoutCard>
  );
}
