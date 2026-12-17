import type { JSX } from 'react';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import type { SeriesData } from '@/components/Charts/MultiLine/MultiLine.types';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { formatDayLabel } from '@/utils/time';
import { BRIDGE_CHAIN_IDS } from '@/pages/ethereum/bridges/constants';
import { chainColor, chainName, provenColor } from '@/pages/ethereum/bridges/utils/bridges';
import { completedName, hasProofStep } from '@/pages/ethereum/bridges/withdrawals/utils/withdrawals';

import type { WithdrawalsChartProps } from './WithdrawalsChart.types';

const countSeries = { step: 'middle' as const, showArea: true, areaOpacity: 0.3 };

/**
 * Withdrawals per day: for one chain, how many were first proven and how many completed; for every chain, each
 * rollup's completed withdrawals, leaving out Lighter, whose volume would flatten the rest. A day without a row had none.
 */
export function WithdrawalsChart({ rows, days, chain }: WithdrawalsChartProps): JSX.Element {
  const perDay = (forChain: string, field: 'proven_count' | 'finalized_count'): number[] =>
    days.map(day => rows.find(r => r.day_start_date === day && r.chain === forChain)?.[field] ?? 0);

  let series: SeriesData[];
  let title: string;
  let subtitle: string;
  if (chain) {
    const proofStep = hasProofStep(rows, chain);
    const completed = completedName(chain);
    title = proofStep ? `Proven and ${completed.toLowerCase()} per day` : `${completed} per day`;
    subtitle = `${chainName(chain)}, each UTC day`;
    series = [
      ...(proofStep
        ? [{ name: 'First proven', data: perDay(chain, 'proven_count'), color: provenColor(), ...countSeries }]
        : []),
      { name: completed, data: perDay(chain, 'finalized_count'), color: chainColor(chain), ...countSeries },
    ];
  } else {
    title = 'Withdrawals completed per day';
    subtitle =
      'Finalized on OP Stack, executed on Arbitrum chains. Lighter pays out many more, so pick it to see its own. Each UTC day';
    series = BRIDGE_CHAIN_IDS.filter(id => id !== 'lighter' && rows.some(row => row.chain === id)).map(id => ({
      name: chainName(id),
      data: perDay(id, 'finalized_count'),
      color: chainColor(id),
      step: 'middle' as const,
    }));
  }

  return (
    <PopoutCard title={title} subtitle={subtitle} anchorId="withdrawals-per-day" modalSize="full">
      {({ inModal }) => (
        <MultiLineChart
          series={series}
          xAxis={{ type: 'category', labels: days.map(formatDayLabel) }}
          yAxis={{ name: 'Withdrawals', min: 0, minInterval: 1 }}
          height={inModal ? 600 : 320}
          showLegend
          legendPosition="top"
        />
      )}
    </PopoutCard>
  );
}
