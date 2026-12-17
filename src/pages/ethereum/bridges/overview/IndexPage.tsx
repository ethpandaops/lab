import type { JSX } from 'react';
import { useSearch } from '@tanstack/react-router';

import { fctBridgeEscrowBalanceDailyServiceList } from '@/api/sdk.gen';
import type { FctBridgeEscrowBalanceDaily } from '@/api/types.gen';
import { Alert } from '@/components/Feedback/Alert';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { useNow } from '@/hooks/useNow';
import { completeBucketEnd, completeUtcDays } from '@/utils/time';
import {
  BRIDGE_CHAIN_IDS,
  BRIDGE_GATES,
  BRIDGE_TABLES,
  DAY_SECONDS,
  HISTORY_DAYS,
  PROOF_LOOKBACK_DAYS,
  SUMMARY_DAYS,
} from '@/pages/ethereum/bridges/constants';
import { ChainFilter } from '@/pages/ethereum/bridges/components/ChainFilter';
import { NoBridgeData } from '@/pages/ethereum/bridges/components/NoBridgeData';
import { useBridgeTables } from '@/pages/ethereum/bridges/hooks/useBridgeTables';
import { useClaims } from '@/pages/ethereum/bridges/hooks/useClaims';
import { useDailyRows } from '@/pages/ethereum/bridges/hooks/useDailyRows';
import { useWithdrawals } from '@/pages/ethereum/bridges/hooks/useWithdrawals';
import { ethHeldByDay, finalizationTimes, latestDay, writtenDays } from '@/pages/ethereum/bridges/utils/bridges';

import { ChainSummaryTable } from './components/ChainSummaryTable';
import { EthHeldChart } from './components/EthHeldChart';
import { OverviewSkeleton } from './components/OverviewSkeleton';
import { chainSummaries } from './utils/overview';

const TABLES = [BRIDGE_GATES.escrow, BRIDGE_GATES.disputeGames, BRIDGE_GATES.assertions, BRIDGE_GATES.opWithdrawals];

/**
 * Bridges overview: one row per chain with the ETH its bridge holds on Ethereum, how often it posts the claims
 * withdrawals are proven against and how long withdrawals take from proof to finalized, and the ETH each bridge held
 * per day.
 */
export function IndexPage(): JSX.Element {
  const { chain } = useSearch({ from: '/ethereum/bridges' });
  const nowMs = useNow(60_000);
  const { status, has } = useBridgeTables(TABLES);
  const ready = status === 'ready';

  const historyDays = completeUtcDays(HISTORY_DAYS + 1, nowMs);
  const today = completeBucketEnd('day', nowMs);
  const start = today - SUMMARY_DAYS * DAY_SECONDS;

  const escrow = useDailyRows<FctBridgeEscrowBalanceDaily>(
    fctBridgeEscrowBalanceDailyServiceList,
    BRIDGE_TABLES.escrow,
    historyDays,
    { is_custody_eq: true },
    ready && has(BRIDGE_GATES.escrow)
  );
  const claims = useClaims(start, {
    games: ready && has(BRIDGE_GATES.disputeGames),
    assertions: ready && has(BRIDGE_GATES.assertions),
  });
  const withdrawals = useWithdrawals(
    today - PROOF_LOOKBACK_DAYS * DAY_SECONDS,
    { finalized_eq: true },
    ready && has(BRIDGE_GATES.opWithdrawals)
  );

  const error = escrow.error ?? claims.error ?? withdrawals.error;
  const isLoading = status === 'loading' || escrow.isLoading || claims.isLoading || withdrawals.isLoading;
  const chains = chain ? [chain] : BRIDGE_CHAIN_IDS;
  const empty = escrow.rows.length === 0 && claims.claims.length === 0 && withdrawals.rows.length === 0;
  const chartDays = writtenDays(historyDays, escrow.rows);
  const held = ethHeldByDay(escrow.rows);
  const charted = chains.filter(id => chartDays.some(day => held.get(day)?.has(id)));

  return (
    <Container>
      <Header
        title="Bridges"
        description="ETH held on Ethereum by each bridge, how often it posts proofs, and how long withdrawals take from proof to finalized"
      />
      {(ready || status === 'loading') && (
        <div className="mb-6">
          <ChainFilter disabled={isLoading} />
        </div>
      )}
      {status === 'missing' && <NoBridgeData reason="network" />}
      {status === 'error' && <Alert variant="error" title="Could not load bridge data" />}
      {error && <Alert variant="error" title="Could not load bridge data" description={error.message} />}
      {!error && isLoading && <OverviewSkeleton />}
      {!error && ready && !isLoading && empty && <NoBridgeData reason="rows" />}
      {!error && ready && !isLoading && !empty && (
        <div className="flex flex-col gap-4">
          <ChainSummaryTable
            rows={chainSummaries({
              chains,
              escrow: escrow.rows,
              days: SUMMARY_DAYS,
              claims: claims.claims,
              finalization: finalizationTimes(withdrawals.rows, start, today),
              start,
              now: Math.floor(nowMs / 1000),
            })}
            day={latestDay(escrow.rows)}
          />
          {charted.length > 0 && <EthHeldChart escrow={escrow.rows} days={chartDays} chains={charted} />}
        </div>
      )}
    </Container>
  );
}
