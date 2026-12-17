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
import { useClaims } from '@/pages/ethereum/bridges/hooks/useClaims';
import { useDailyRows } from '@/pages/ethereum/bridges/hooks/useDailyRows';
import {
  batchProofs,
  chainProofs,
  coversChain,
  isContested,
  writtenDays,
} from '@/pages/ethereum/bridges/utils/bridges';

import { ContestedTable } from './components/ContestedTable';
import { LayerZeroCard } from './components/LayerZeroCard';
import { ProofsSkeleton } from './components/ProofsSkeleton';
import { ProofsTable } from './components/ProofsTable';
import { VerifierCallsChart } from './components/VerifierCallsChart';

const TABLES = [
  BRIDGE_GATES.disputeGames,
  BRIDGE_GATES.assertions,
  BRIDGE_GATES.proofs,
  BRIDGE_GATES.layerzero,
  BRIDGE_GATES.verifierCalls,
];

/**
 * Bridge proofs: each chain's dispute games, assertions and batches over the last 30 days, the contested ones, LayerZero
 * messages into Ethereum and calls into proof verifiers.
 */
export function IndexPage(): JSX.Element {
  const { chain } = useSearch({ from: '/ethereum/bridges' });
  const nowMs = useNow(60_000);
  const { status, has } = useBridgeTables(TABLES);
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

  const dailyReads = [batches, layerzero, verifierCalls];
  const error = [claims, ...dailyReads].find(read => read.error)?.error;
  const isLoading = status === 'loading' || [claims, ...dailyReads].some(read => read.isLoading);
  const empty = claims.claims.length === 0 && dailyReads.every(read => read.rows.length === 0);
  const newest = Math.max(0, ...claims.claims.map(claim => claim.created));
  const proofRows = [
    ...chainProofs(claims.claims, chain),
    ...(!chain || chain === 'lighter' ? batchProofs(batches.rows, writtenDays(days, batches.rows), newest) : []),
  ];
  const claimChain = chain !== 'layerzero' && chain !== 'lighter';
  const contested = claims.claims
    .filter(claim => isContested(claim) && coversChain({ chain: claim.chain, shared_with: claim.sharedWith }, chain))
    .reverse();
  const packets = !chain || chain === 'layerzero' ? layerzero.rows : [];
  const calls = chain ? verifierCalls.rows.filter(row => row.chain === chain) : verifierCalls.rows;

  return (
    <Container>
      <Header
        title="Proofs"
        description="Dispute games, assertions and batches that secure each rollup bridge, LayerZero messages into Ethereum, and proof verifier calls"
      />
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
          {chain !== 'layerzero' && <ProofsTable rows={proofRows} />}
          {claimChain && <ContestedTable rows={contested} />}
          {packets.length > 0 && <LayerZeroCard rows={packets} />}
          {chain === 'layerzero' && packets.length === 0 && (
            <Alert variant="info" title="No LayerZero messages into Ethereum in the last 30 days" />
          )}
          {calls.length > 0 && <VerifierCallsChart rows={calls} days={writtenDays(days, verifierCalls.rows)} />}
        </div>
      )}
    </Container>
  );
}
