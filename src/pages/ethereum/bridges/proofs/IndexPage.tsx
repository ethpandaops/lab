import type { JSX } from 'react';
import { useSearch } from '@tanstack/react-router';

import {
  fctBridgeProofDailyServiceList,
  fctLayerzeroPacketDailyServiceList,
  fctVerifierCallDailyServiceList,
} from '@/api/sdk.gen';
import type { FctBridgeProofDaily, FctLayerzeroPacketDaily, FctVerifierCallDaily } from '@/api/types.gen';
import { Alert } from '@/components/Feedback/Alert';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { useNow } from '@/hooks/useNow';
import { completeBucketEnd, completeUtcDays } from '@/utils/time';
import { BRIDGE_GATES, BRIDGE_TABLES, DAY_SECONDS, SUMMARY_DAYS } from '@/pages/ethereum/bridges/constants';
import { ChainFilter } from '@/pages/ethereum/bridges/components/ChainFilter';
import { NoBridgeData } from '@/pages/ethereum/bridges/components/NoBridgeData';
import { useBridgeTables } from '@/pages/ethereum/bridges/hooks/useBridgeTables';
import { useDailyRows } from '@/pages/ethereum/bridges/hooks/useDailyRows';
import { chainProofs, writtenDays } from '@/pages/ethereum/bridges/utils/bridges';

import { ContestedTable } from './components/ContestedTable';
import { LayerZeroCard } from './components/LayerZeroCard';
import { ProofsSkeleton } from './components/ProofsSkeleton';
import { ProofsTable } from './components/ProofsTable';
import { VerifierCallsChart } from './components/VerifierCallsChart';
import { useContestedClaims } from './hooks/useContestedClaims';
import { contestedClaims } from './utils/proofs';

const TABLES = [
  BRIDGE_GATES.proofs,
  BRIDGE_GATES.disputeGames,
  BRIDGE_GATES.assertions,
  BRIDGE_GATES.layerzero,
  BRIDGE_GATES.verifierCalls,
];

/**
 * Bridge proofs: each chain's dispute games, assertions and batches over the last 30 days, the contested ones,
 * LayerZero messages into Ethereum and calls into proof verifiers.
 */
export function IndexPage(): JSX.Element {
  const { chain } = useSearch({ from: '/ethereum/bridges' });
  const nowMs = useNow(60_000);
  const { status, has } = useBridgeTables(TABLES);
  const ready = status === 'ready';

  const days = completeUtcDays(SUMMARY_DAYS, nowMs);
  const today = completeBucketEnd('day', nowMs);
  const proofs = useDailyRows<FctBridgeProofDaily>(
    fctBridgeProofDailyServiceList,
    BRIDGE_TABLES.proofs,
    days,
    {},
    ready && has(BRIDGE_GATES.proofs)
  );
  const layerzero = useDailyRows<FctLayerzeroPacketDaily>(
    fctLayerzeroPacketDailyServiceList,
    BRIDGE_TABLES.layerzero,
    days,
    {},
    ready && has(BRIDGE_GATES.layerzero)
  );
  const verifierCalls = useDailyRows<FctVerifierCallDaily>(
    fctVerifierCallDailyServiceList,
    BRIDGE_TABLES.verifierCalls,
    days,
    {},
    ready && has(BRIDGE_GATES.verifierCalls)
  );
  const claims = useContestedClaims(today - SUMMARY_DAYS * DAY_SECONDS, today, {
    games: ready && has(BRIDGE_GATES.disputeGames),
    assertions: ready && has(BRIDGE_GATES.assertions),
  });

  const reads = [proofs, layerzero, verifierCalls];
  const error = [...reads, claims].find(read => read.error)?.error;
  const isLoading = status === 'loading' || [...reads, claims].some(read => read.isLoading);
  const empty =
    reads.every(read => read.rows.length === 0) && claims.games.length === 0 && claims.assertions.length === 0;

  const proofRows = chainProofs(proofs.rows, chain, writtenDays(days, proofs.rows), Math.floor(nowMs / 1000));
  const contestable = !chain || proofRows.some(row => row.kind !== 'lighter_batch');
  const packets = !chain || chain === 'layerzero' ? layerzero.rows : [];
  const calls = chain ? verifierCalls.rows.filter(row => row.chain === chain) : verifierCalls.rows;

  return (
    <Container>
      <Header
        title="Proofs"
        description="Dispute games, assertions and batches that secure each bridge, and LayerZero messages into Ethereum"
      />
      {(ready || status === 'loading') && (
        <div className="mb-6">
          <ChainFilter disabled={isLoading} />
        </div>
      )}
      {status === 'missing' && <NoBridgeData reason="network" />}
      {status === 'error' && <Alert variant="error" title="Could not load proofs" />}
      {error && <Alert variant="error" title="Could not load proofs" description={error.message} />}
      {!error && isLoading && <ProofsSkeleton />}
      {!error && ready && !isLoading && empty && <NoBridgeData reason="rows" />}
      {!error && ready && !isLoading && !empty && (
        <div className="flex flex-col gap-4">
          {proofRows.length > 0 && <ProofsTable rows={proofRows} />}
          {contestable && (claims.games.length > 0 || claims.assertions.length > 0) && (
            <ContestedTable rows={contestedClaims(claims.games, claims.assertions, chain)} />
          )}
          {packets.length > 0 && <LayerZeroCard rows={packets} />}
          {calls.length > 0 && <VerifierCallsChart rows={calls} days={writtenDays(days, verifierCalls.rows)} />}
          {proofRows.length === 0 && packets.length === 0 && calls.length === 0 && (
            <Alert variant="info" title="No proofs for this chain in the last 30 days" />
          )}
        </div>
      )}
    </Container>
  );
}
