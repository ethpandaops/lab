import type { JSX } from 'react';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import type { SeriesData } from '@/components/Charts/MultiLine/MultiLine.types';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { formatDayLabel } from '@/utils/time';
import { BRIDGE_CHAIN_IDS } from '@/pages/ethereum/bridges/constants';
import { chainColor, chainName, provenColor } from '@/pages/ethereum/bridges/utils/bridges';
import { hasProofStep } from '@/pages/ethereum/bridges/withdrawals/utils/withdrawals';

import type { WithdrawalsChartProps } from './WithdrawalsChart.types';

/** What paid out means on each kind of chain, for the expanded chart */
const PAID_OUT =
  'A withdrawal counts on the day it pays out on Ethereum: when it is finalized on OP Stack chains, executed on Arbitrum chains, and paid out on Lighter. Proven counts the withdrawals first proven that day, a step only OP Stack chains have.';

const countSeries = { step: 'middle' as const, showArea: true, areaOpacity: 0.3 };

/**
 * Withdrawals per day: for one chain, how many were first proven and how many paid out; for several, each one's paid
 * out withdrawals. With every chain shown it leaves out Lighter, whose volume would flatten the rest. A day without a
 * row had none.
 */
export function WithdrawalsChart({ rows, days, chains }: WithdrawalsChartProps): JSX.Element {
  const chain = chains?.length === 1 ? chains[0] : undefined;
  const perDay = (forChain: string, field: 'proven_count' | 'finalized_count'): number[] =>
    days.map(day => rows.find(r => r.day_start_date === day && r.chain === forChain)?.[field] ?? 0);

  const proofStep = chain !== undefined && hasProofStep(rows, chain);
  const series: SeriesData[] = chain
    ? [
        ...(proofStep
          ? [{ name: 'Proven', data: perDay(chain, 'proven_count'), color: provenColor(), ...countSeries }]
          : []),
        { name: 'Paid out', data: perDay(chain, 'finalized_count'), color: chainColor(chain), ...countSeries },
      ]
    : BRIDGE_CHAIN_IDS.filter(id => (chains || id !== 'lighter') && rows.some(row => row.chain === id)).map(id => ({
        name: chainName(id),
        data: perDay(id, 'finalized_count'),
        color: chainColor(id),
        step: 'middle' as const,
      }));

  return (
    <PopoutCard
      title="Withdrawals per day"
      subtitle={chain ? `${chainName(chain)}, paid out on Ethereum. Daily, UTC` : 'Paid out on Ethereum. Daily, UTC'}
      modalDescription={PAID_OUT}
      anchorId="withdrawals-per-day"
      modalSize="full"
    >
      {({ inModal }) => (
        <>
          {!chains && (
            <p className="mb-2 text-xs text-muted">
              Lighter is left out while every chain shows, as its volume would flatten the rest
            </p>
          )}
          <MultiLineChart
            series={series}
            xAxis={{ type: 'category', labels: days.map(formatDayLabel) }}
            yAxis={{ name: 'Withdrawals', min: 0, minInterval: 1 }}
            height={inModal ? 600 : 320}
            showLegend
            legendPosition="top"
          />
        </>
      )}
    </PopoutCard>
  );
}
