import { useState, type JSX } from 'react';
import clsx from 'clsx';
import { InformationCircleIcon } from '@heroicons/react/24/outline';
import { Card } from '@/components/Layout/Card';
import { MiniStat } from '@/components/DataDisplay/MiniStat';
import type { SlotEngineTimingsData } from '@/pages/ethereum/slots/hooks/useSlotEngineTimings';
import { ClientVersionBreakdown } from '@/pages/ethereum/execution/timings/components/ClientVersionBreakdown';
import { ReferenceNodesInfoDialog } from '@/pages/ethereum/execution/timings/components/ReferenceNodesInfoDialog';

export interface EngineTimingsCardProps {
  data: SlotEngineTimingsData | null;
  isLoading: boolean;
  hasBlobsInSlot: boolean;
  /** Slot number for expandable row feature */
  slot?: number;
  /** Whether each call's timings are the EIP-7870 reference nodes', rather than general Xatu nodes' */
  referenceNodes: { newPayload: boolean; getBlobs: boolean };
}

/**
 * Card displaying engine API timing data for a specific slot.
 * Shows newPayload and getBlobs metrics with per-EL-client breakdown.
 */
export function EngineTimingsCard({
  data,
  isLoading,
  hasBlobsInSlot,
  slot,
  referenceNodes,
}: EngineTimingsCardProps): JSX.Element | null {
  const [showRefNodeInfo, setShowRefNodeInfo] = useState(false);

  // Don't render anything if no data and not loading
  if (!isLoading && !data?.newPayloadByStatus?.length && !data?.getBlobsByStatus?.length) {
    return null;
  }

  if (isLoading) {
    return (
      <Card title="Engine API Timings">
        <div className="space-y-3">
          <div className="h-16 animate-shimmer rounded-xs bg-linear-to-r from-border-30 via-surface-50 to-border-30 bg-size-shimmer" />
          <div className="h-16 animate-shimmer rounded-xs bg-linear-to-r from-border-30 via-surface-50 to-border-30 bg-size-shimmer" />
        </div>
      </Card>
    );
  }

  const { newPayloadByStatus, newPayloadByClient, getBlobsByStatus, getBlobsByClient } = data!;

  // Filter to VALID status only for summary stats
  const newPayloadValidRows = newPayloadByStatus.filter(r => r.status?.toUpperCase() === 'VALID');

  // Aggregate newPayload stats from VALID status rows only (weighted by observation count)
  const newPayloadTotalObs = newPayloadValidRows.reduce((sum, r) => sum + (r.observation_count ?? 0), 0);
  const newPayloadWeightedMedian = newPayloadValidRows.reduce(
    (sum, r) => sum + (r.median_duration_ms ?? 0) * (r.observation_count ?? 0),
    0
  );
  const newPayloadMedian = newPayloadTotalObs > 0 ? newPayloadWeightedMedian / newPayloadTotalObs : 0;
  // Calculate min/max for range display
  let newPayloadMin = Infinity;
  let newPayloadMax = 0;
  newPayloadValidRows.forEach(r => {
    const min = r.min_duration_ms ?? 0;
    const max = r.max_duration_ms ?? 0;
    if (min > 0 && min < newPayloadMin) newPayloadMin = min;
    if (max > newPayloadMax) newPayloadMax = max;
  });
  if (newPayloadMin === Infinity) newPayloadMin = 0;

  // Aggregate getBlobs stats from SUCCESS status rows only (weighted by observation count)
  const getBlobsSuccessRows = getBlobsByStatus.filter(r => r.status?.toUpperCase() === 'SUCCESS');
  const getBlobsTotalObs = getBlobsSuccessRows.reduce((sum, r) => sum + (r.observation_count ?? 0), 0);
  const getBlobsWeightedMedian = getBlobsSuccessRows.reduce(
    (sum, r) => sum + (r.median_duration_ms ?? 0) * (r.observation_count ?? 0),
    0
  );
  const getBlobsMedian = getBlobsTotalObs > 0 ? getBlobsWeightedMedian / getBlobsTotalObs : 0;
  // Calculate min/max for range display
  let getBlobsMin = Infinity;
  let getBlobsMax = 0;
  getBlobsSuccessRows.forEach(r => {
    const min = r.min_duration_ms ?? 0;
    const max = r.max_duration_ms ?? 0;
    if (min > 0 && min < getBlobsMin) getBlobsMin = min;
    if (max > getBlobsMax) getBlobsMax = max;
  });
  if (getBlobsMin === Infinity) getBlobsMin = 0;

  const hasNewPayloadData = newPayloadTotalObs > 0 || newPayloadByClient.length > 0;
  const hasGetBlobsData = getBlobsTotalObs > 0;
  const hasClientData = newPayloadByClient.length > 0;
  const getBlobsSuccessByClient = getBlobsByClient.filter(r => r.status?.toUpperCase() === 'SUCCESS');
  const hasGetBlobsClientData = getBlobsSuccessByClient.length > 0;

  // Don't render if no data at all
  if (!hasNewPayloadData && !hasGetBlobsData) {
    return null;
  }

  const showGetBlobsSection = hasBlobsInSlot || hasGetBlobsData;
  const showBothSections = hasNewPayloadData && showGetBlobsSection;

  const nodesInfo = (
    <button
      onClick={() => setShowRefNodeInfo(true)}
      className="rounded-xs p-1 text-muted transition-colors hover:text-foreground"
      aria-label="Learn more about reference Xatu nodes"
    >
      <InformationCircleIcon className="size-5" />
    </button>
  );
  const nodes = (reference: boolean): string =>
    reference ? '' : ', on general Xatu nodes rather than reference hardware';

  return (
    <div className={clsx('grid gap-6', showBothSections ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1')}>
      {/* newPayload Section */}
      {hasNewPayloadData && (
        <Card
          title="engine_newPayload"
          subtitle={`Block validation timing${nodes(referenceNodes.newPayload)}`}
          actions={referenceNodes.newPayload && nodesInfo}
        >
          {/* Summary Stats */}
          <div className="mb-6 grid grid-cols-2 gap-4">
            <MiniStat label="Median" value={`${newPayloadMedian.toFixed(0)} ms`} />
            <MiniStat label="Range" value={`${newPayloadMin} – ${newPayloadMax} ms`} />
          </div>

          {/* Per-Client Breakdown - all statuses, expand to see details */}
          {hasClientData && (
            <ClientVersionBreakdown
              data={newPayloadByClient}
              noCard
              hideObservations
              hideRange
              hideActive
              expandable={referenceNodes.newPayload}
              slot={slot}
              durationStatusFilter="VALID"
            />
          )}
        </Card>
      )}

      {/* getBlobs Section - show if there's timing data or if slot has blobs */}
      {showGetBlobsSection && (
        <Card
          title="engine_getBlobs"
          subtitle={`Blob retrieval timing${nodes(referenceNodes.getBlobs)}`}
          actions={referenceNodes.getBlobs && nodesInfo}
        >
          {hasGetBlobsData ? (
            <>
              {/* Summary Stats */}
              <div className="mb-6 grid grid-cols-2 gap-4">
                <MiniStat label="Median" value={`${getBlobsMedian.toFixed(0)} ms`} />
                <MiniStat label="Range" value={`${getBlobsMin} – ${getBlobsMax} ms`} />
              </div>

              {/* Per-Client Breakdown - only SUCCESS status */}
              {hasGetBlobsClientData && (
                <ClientVersionBreakdown
                  data={getBlobsSuccessByClient}
                  noCard
                  hideObservations
                  hideRange
                  hideActive
                  showBlobCount
                  blobCountLabel="Blobs"
                />
              )}
            </>
          ) : (
            <p className="text-sm text-muted">No timing data available for this slot</p>
          )}
        </Card>
      )}

      {/* Reference Node Info Dialog */}
      <ReferenceNodesInfoDialog open={showRefNodeInfo} onClose={() => setShowRefNodeInfo(false)} />
    </div>
  );
}
