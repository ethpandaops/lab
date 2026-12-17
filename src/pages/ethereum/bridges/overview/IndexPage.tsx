import type { JSX } from 'react';
import { useSearch } from '@tanstack/react-router';

import {
  fctBridgeEscrowBalanceDailyServiceList,
  fctBridgeProofDailyServiceList,
  fctBridgeWithdrawalDailyServiceList,
} from '@/api/sdk.gen';
import type { FctBridgeEscrowBalanceDaily, FctBridgeProofDaily, FctBridgeWithdrawalDaily } from '@/api/types.gen';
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
  SUMMARY_DAYS,
} from '@/pages/ethereum/bridges/constants';
import { ChainFilter } from '@/pages/ethereum/bridges/components/ChainFilter';
import { NoBridgeData } from '@/pages/ethereum/bridges/components/NoBridgeData';
import { useBridgeTables } from '@/pages/ethereum/bridges/hooks/useBridgeTables';
import { useContractChanges } from '@/pages/ethereum/bridges/hooks/useContractChanges';
import { useDailyRows } from '@/pages/ethereum/bridges/hooks/useDailyRows';
import { ethHeldByDay, latestDay, writtenDays } from '@/pages/ethereum/bridges/utils/bridges';

import { ChainSummaryTable } from './components/ChainSummaryTable';
import { EthHeldChart } from './components/EthHeldChart';
import { OverviewSkeleton } from './components/OverviewSkeleton';
import { chainSummaries } from './utils/overview';

const TABLES = [BRIDGE_GATES.escrow, BRIDGE_GATES.proofs, BRIDGE_GATES.withdrawals, BRIDGE_GATES.changes];

/**
 * Bridges overview: one row per chain with the ETH its bridge holds on Ethereum, how often it posts proofs, how long
 * withdrawals take from proof to finalized and when its contracts last changed, and the ETH each bridge held per day.
 */
export function IndexPage(): JSX.Element {
  const { chain } = useSearch({ from: '/ethereum/bridges' });
  const nowMs = useNow(60_000);
  const { status, has } = useBridgeTables(TABLES);
  const ready = status === 'ready';

  const historyDays = completeUtcDays(HISTORY_DAYS + 1, nowMs);
  const summaryDays = historyDays.slice(-SUMMARY_DAYS);
  const today = completeBucketEnd('day', nowMs);
  const since = today - historyDays.length * DAY_SECONDS;

  const escrow = useDailyRows<FctBridgeEscrowBalanceDaily>(
    fctBridgeEscrowBalanceDailyServiceList,
    BRIDGE_TABLES.escrow,
    historyDays,
    { is_custody_eq: true },
    ready && has(BRIDGE_GATES.escrow)
  );
  const proofs = useDailyRows<FctBridgeProofDaily>(
    fctBridgeProofDailyServiceList,
    BRIDGE_TABLES.proofs,
    summaryDays,
    {},
    ready && has(BRIDGE_GATES.proofs)
  );
  const withdrawals = useDailyRows<FctBridgeWithdrawalDaily>(
    fctBridgeWithdrawalDailyServiceList,
    BRIDGE_TABLES.withdrawals,
    summaryDays,
    {},
    ready && has(BRIDGE_GATES.withdrawals)
  );
  const changes = useContractChanges(since, today, ready && has(BRIDGE_GATES.changes));

  const reads = [escrow, proofs, withdrawals, changes];
  const error = reads.find(read => read.error)?.error;
  const isLoading = status === 'loading' || reads.some(read => read.isLoading);
  const chains = chain ? [chain] : BRIDGE_CHAIN_IDS;
  const empty = reads.every(read => read.rows.length === 0);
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
              proofs: proofs.rows,
              proofDays: writtenDays(summaryDays, proofs.rows),
              withdrawals: withdrawals.rows,
              changes: changes.rows,
              days: SUMMARY_DAYS,
              nowSeconds: Math.floor(nowMs / 1000),
            })}
            day={latestDay(escrow.rows)}
          />
          {charted.length > 0 && (
            <EthHeldChart escrow={escrow.rows} changes={changes.rows} days={chartDays} chains={charted} />
          )}
        </div>
      )}
    </Container>
  );
}
