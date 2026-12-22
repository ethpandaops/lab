import type { JSX } from 'react';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import type { AccessListRow, AccessListTimeline } from '@/pages/ethereum/execution/block-access-lists/types';
import {
  averageOverlap,
  formatPercent,
  overlapPercent,
} from '@/pages/ethereum/execution/block-access-lists/utils/access-lists';
import { getDataVizColors } from '@/utils';

/** How many of a block's transactions write something an earlier one wrote, over the range */
export function OverlapCard({
  rows,
  timeline: { axis, series, sparse },
}: {
  rows: AccessListRow[];
  timeline: AccessListTimeline;
}): JSX.Element {
  const { CHART_CATEGORICAL_COLORS: palette } = getDataVizColors();
  const overlap = averageOverlap(rows);

  return (
    <PopoutCard
      title={
        overlap === null
          ? 'Transactions that overlap'
          : `${formatPercent(overlap)} of the average block's transactions overlap an earlier one`
      }
      headline
      subtitle="They write a storage slot, balance, nonce or code that an earlier transaction in the block wrote"
      anchorId="write-independent"
      downloadFilename="overlapping-transactions"
      modalSize="full"
    >
      {({ inModal }) => (
        <MultiLineChart
          series={[
            {
              name: 'Highest 5%',
              data: series(r => overlapPercent(r?.p05_independent_transaction_share)),
              color: palette[2],
              lineStyle: 'dashed',
              showSymbol: sparse,
            },
            {
              name: 'Median block',
              data: series(r => overlapPercent(r?.p50_independent_transaction_share)),
              color: palette[0],
              showSymbol: sparse,
            },
            {
              name: 'Median, other senders only',
              data: series(r => overlapPercent(r?.p50_cross_sender_independent_transaction_share)),
              color: palette[1],
              showSymbol: sparse,
            },
          ]}
          xAxis={{ type: 'category', ...axis }}
          yAxis={{ name: '% of transactions', min: 0, max: 100, formatter: v => `${v}%` }}
          height={inModal ? 560 : 260}
          showLegend
          legendPosition="top"
          endLabels={false}
        />
      )}
    </PopoutCard>
  );
}
