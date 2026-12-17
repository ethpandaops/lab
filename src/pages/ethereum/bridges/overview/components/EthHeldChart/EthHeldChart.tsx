import type { JSX } from 'react';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { formatDayLabel } from '@/utils/time';
import { chainColor, custodyName, ethHeldByDay } from '@/pages/ethereum/bridges/utils/bridges';

import type { EthHeldChartProps } from './EthHeldChart.types';

/** ETH each bridge held at the end of each day, one line per chain */
export function EthHeldChart({ escrow, days, chains }: EthHeldChartProps): JSX.Element {
  const held = ethHeldByDay(escrow);
  return (
    <PopoutCard title="ETH held by bridge" subtitle="End of each day (UTC)" anchorId="eth-held" modalSize="full">
      {({ inModal }) => (
        <MultiLineChart
          series={chains.map(chain => ({
            name: custodyName(chain),
            data: days.map(day => {
              const eth = held.get(day)?.get(chain);
              return eth === undefined ? null : Math.round(eth);
            }),
            color: chainColor(chain),
          }))}
          xAxis={{ type: 'category', labels: days.map(formatDayLabel) }}
          yAxis={{ name: 'ETH', min: 0 }}
          height={inModal ? 600 : 360}
          showLegend
          legendPosition="top"
          enableDataZoom
        />
      )}
    </PopoutCard>
  );
}
