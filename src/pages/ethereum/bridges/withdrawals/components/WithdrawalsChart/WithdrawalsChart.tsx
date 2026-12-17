import type { JSX } from 'react';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import type { SeriesData } from '@/components/Charts/MultiLine/MultiLine.types';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { formatDayLabel } from '@/utils/time';
import { chainColor, chainName, hasProofStep, provenColor } from '@/pages/ethereum/bridges/utils/bridges';

import type { WithdrawalsChartProps } from './WithdrawalsChart.types';

const countSeries = { step: 'middle' as const, showArea: true, areaOpacity: 0.3 };

/**
 * Withdrawals per day: for one chain, how many were first proven and how many finalized; for every chain, each
 * chain's finalizations. A day without a row had none.
 */
export function WithdrawalsChart({ rows, days, chain, chains }: WithdrawalsChartProps): JSX.Element {
  const perDay = (forChain: string, field: 'proven_count' | 'finalized_count'): number[] =>
    days.map(day => rows.find(r => r.day_start_date === day && r.chain === forChain)?.[field] ?? 0);

  let series: SeriesData[];
  let title: string;
  if (chain) {
    const proofStep = hasProofStep(rows, chain);
    title = proofStep ? 'Proven and finalized per day' : 'Finalized per day';
    series = [
      ...(proofStep
        ? [{ name: 'First proven', data: perDay(chain, 'proven_count'), color: provenColor(), ...countSeries }]
        : []),
      { name: 'Finalized', data: perDay(chain, 'finalized_count'), color: chainColor(chain), ...countSeries },
    ];
  } else {
    title = 'Finalized per day';
    series = chains
      .filter(id => rows.some(row => row.chain === id))
      .map(id => ({
        name: chainName(id),
        data: perDay(id, 'finalized_count'),
        color: chainColor(id),
        step: 'middle' as const,
      }));
  }

  return (
    <PopoutCard
      title={title}
      subtitle={chain ? `${chainName(chain)}, each UTC day` : 'Each UTC day'}
      anchorId="withdrawals-per-day"
      modalSize="full"
    >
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
