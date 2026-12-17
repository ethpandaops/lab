import type { JSX } from 'react';
import { useSearch } from '@tanstack/react-router';

import { fctLayerzeroPacketDailyServiceList } from '@/api/sdk.gen';
import type { FctLayerzeroPacketDaily } from '@/api/types.gen';
import { Alert } from '@/components/Feedback/Alert';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { useNow } from '@/hooks/useNow';
import { completeBucketEnd, completeUtcDays } from '@/utils/time';
import {
  BRIDGE_GATES,
  BRIDGE_TABLES,
  DAY_SECONDS,
  SUMMARY_DAYS,
  type BridgeChain,
} from '@/pages/ethereum/bridges/constants';
import { ChainFilter } from '@/pages/ethereum/bridges/components/ChainFilter';
import { NoBridgeData } from '@/pages/ethereum/bridges/components/NoBridgeData';
import { useBridgeTables } from '@/pages/ethereum/bridges/hooks/useBridgeTables';
import { useClaims } from '@/pages/ethereum/bridges/hooks/useClaims';
import { useDailyRows } from '@/pages/ethereum/bridges/hooks/useDailyRows';
import { chainProofs, coversChain, isContested } from '@/pages/ethereum/bridges/utils/bridges';

import { ContestedTable } from './components/ContestedTable';
import { LayerZeroCard } from './components/LayerZeroCard';
import { ProofsSkeleton } from './components/ProofsSkeleton';
import { ProofsTable } from './components/ProofsTable';

const TABLES = [BRIDGE_GATES.disputeGames, BRIDGE_GATES.assertions, BRIDGE_GATES.layerzero];

/** The chains whose claims or messages Ethereum verifies */
const CHAINS: readonly BridgeChain[] = [
  'base',
  'arbitrum_one',
  'op_mainnet',
  'unichain',
  'robinhood_chain',
  'layerzero',
];

/**
 * Bridge proofs: each chain's dispute games and assertions over the last 30 days, the contested ones, and LayerZero
 * messages into Ethereum.
 */
export function IndexPage(): JSX.Element {
  const { chain: selected } = useSearch({ from: '/ethereum/bridges' });
  const chain = selected && CHAINS.includes(selected) ? selected : undefined;
  const nowMs = useNow(60_000);
  const { status, has } = useBridgeTables(TABLES);
  const ready = status === 'ready';

  const today = completeBucketEnd('day', nowMs);
  const start = today - SUMMARY_DAYS * DAY_SECONDS;
  const claims = useClaims(start, today, {
    games: ready && has(BRIDGE_GATES.disputeGames),
    assertions: ready && has(BRIDGE_GATES.assertions),
  });
  const layerzero = useDailyRows<FctLayerzeroPacketDaily>(
    fctLayerzeroPacketDailyServiceList,
    BRIDGE_TABLES.layerzero,
    completeUtcDays(SUMMARY_DAYS, nowMs),
    {},
    ready && has(BRIDGE_GATES.layerzero)
  );

  const error = claims.error ?? layerzero.error;
  const isLoading = status === 'loading' || claims.isLoading || layerzero.isLoading;
  const empty = claims.claims.length === 0 && layerzero.rows.length === 0;
  const proofRows = chainProofs(claims.claims, chain);
  const contested = claims.claims
    .filter(claim => isContested(claim) && coversChain({ chain: claim.chain, shared_with: claim.sharedWith }, chain))
    .reverse();
  const packets = !chain || chain === 'layerzero' ? layerzero.rows : [];

  return (
    <Container>
      <Header
        title="Proofs"
        description="Dispute games and assertions that secure each rollup bridge, and LayerZero messages into Ethereum"
      />
      {(ready || status === 'loading') && (
        <div className="mb-6">
          <ChainFilter chains={CHAINS} disabled={isLoading} />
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
          {chain !== 'layerzero' && <ContestedTable rows={contested} />}
          {packets.length > 0 && <LayerZeroCard rows={packets} />}
          {chain === 'layerzero' && packets.length === 0 && (
            <Alert variant="info" title="No LayerZero messages into Ethereum in the last 30 days" />
          )}
        </div>
      )}
    </Container>
  );
}
