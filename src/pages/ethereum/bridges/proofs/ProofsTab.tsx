import type { JSX } from 'react';
import { useSearch } from '@tanstack/react-router';

import { fctBridgeProofDailyServiceList, fctLayerzeroPacketDailyServiceList } from '@/api/sdk.gen';
import type { FctBridgeProofDaily, FctLayerzeroPacketDaily } from '@/api/types.gen';
import { Alert } from '@/components/Feedback/Alert';
import { useNow } from '@/hooks/useNow';
import { completeBucketEnd, completeUtcDays } from '@/utils/time';
import {
  BRIDGE_GATES,
  BRIDGE_TABLES,
  DAY_SECONDS,
  ROLLUP_SOURCES,
  SUMMARY_DAYS,
  type BridgeChain,
} from '@/pages/ethereum/bridges/constants';
import { ChainFilter } from '@/pages/ethereum/bridges/components/ChainFilter';
import { NoBridgeData } from '@/pages/ethereum/bridges/components/NoBridgeData';
import { useBridgeTables } from '@/pages/ethereum/bridges/hooks/useBridgeTables';
import { useClaims } from '@/pages/ethereum/bridges/hooks/useClaims';
import { useDailyRows } from '@/pages/ethereum/bridges/hooks/useDailyRows';
import {
  batchProofs,
  chainProofs,
  coversChain,
  isContested,
  parseChains,
} from '@/pages/ethereum/bridges/utils/bridges';

import { ContestedTable } from './components/ContestedTable';
import { LayerZeroCard } from './components/LayerZeroCard';
import { ProofsSkeleton } from './components/ProofsSkeleton';
import { ProofsTable } from './components/ProofsTable';

const TABLES = [BRIDGE_GATES.disputeGames, BRIDGE_GATES.assertions, BRIDGE_GATES.proofs, BRIDGE_GATES.layerzero];

/**
 * Bridge proofs: each chain's dispute games, assertions and batches over the last 30 days, the contested ones, and
 * LayerZero messages into Ethereum.
 */
export function ProofsTab(): JSX.Element {
  const chains = parseChains(useSearch({ from: '/ethereum/bridges' }).chain);
  const shows = (id: BridgeChain): boolean => !chains || chains.includes(id);
  const nowMs = useNow(60_000);
  const { status, has, daysWhole } = useBridgeTables(TABLES);
  const ready = status === 'ready';

  const today = completeBucketEnd('day', nowMs);
  const start = today - SUMMARY_DAYS * DAY_SECONDS;
  const claims = useClaims(start, today, {
    games: ready && has(BRIDGE_GATES.disputeGames),
    assertions: ready && has(BRIDGE_GATES.assertions),
  });
  const days = completeUtcDays(SUMMARY_DAYS, nowMs);
  const batches = useDailyRows<FctBridgeProofDaily>(
    fctBridgeProofDailyServiceList,
    BRIDGE_TABLES.proofs,
    days,
    { kind_eq: 'lighter_batch' },
    ready && daysWhole(ROLLUP_SOURCES.proofs, nowMs)
  );
  const lighterShown = shows('lighter');
  const batchesIndexing = ready && has(BRIDGE_GATES.proofs) && !daysWhole(ROLLUP_SOURCES.proofs, nowMs);
  const layerzero = useDailyRows<FctLayerzeroPacketDaily>(
    fctLayerzeroPacketDailyServiceList,
    BRIDGE_TABLES.layerzero,
    days,
    {},
    ready && has(BRIDGE_GATES.layerzero)
  );

  const dailyReads = [batches, layerzero];
  const error = [claims, ...dailyReads].find(read => read.error)?.error;
  const isLoading = status === 'loading' || [claims, ...dailyReads].some(read => read.isLoading);
  const empty = !batchesIndexing && claims.claims.length === 0 && dailyReads.every(read => read.rows.length === 0);
  const proofRows = [
    ...chainProofs(claims.claims, chains),
    ...(lighterShown ? batchProofs(batches.rows, days, claims.claims) : []),
  ];
  const proofChains = !chains || chains.some(id => id !== 'layerzero');
  const claimChains = !chains || chains.some(id => id !== 'layerzero' && id !== 'lighter');
  const contested = claims.claims
    .filter(claim => isContested(claim) && coversChain({ chain: claim.chain, shared_with: claim.sharedWith }, chains))
    .reverse();
  const packets = shows('layerzero') ? layerzero.rows : [];

  return (
    <>
      {(ready || status === 'loading') && (
        <div className="mb-6">
          <ChainFilter disabled={isLoading} />
        </div>
      )}
      {status === 'missing' && <NoBridgeData reason="network" />}
      {(status === 'error' || error) && (
        <Alert variant="error" title="Could not load proofs" description={error?.message} />
      )}
      {!error && isLoading && <ProofsSkeleton />}
      {!error && ready && !isLoading && empty && <NoBridgeData reason="rows" />}
      {!error && ready && !isLoading && !empty && (
        <div className="flex flex-col gap-4">
          {batchesIndexing && lighterShown && (
            <Alert
              variant="info"
              title="Lighter’s batches are still being indexed"
              description="Lighter’s row fills in once its batches are indexed up to today."
            />
          )}
          {proofChains && !(lighterShown && batchesIndexing && proofRows.length === 0) && (
            <ProofsTable rows={proofRows} resetKey={chains?.join()} />
          )}
          {claimChains && <ContestedTable rows={contested} resetKey={chains?.join()} />}
          {packets.length > 0 && <LayerZeroCard rows={packets} />}
          {chains?.includes('layerzero') && packets.length === 0 && (
            <Alert variant="info" title="No LayerZero messages into Ethereum in the last 30 days" />
          )}
        </div>
      )}
    </>
  );
}
