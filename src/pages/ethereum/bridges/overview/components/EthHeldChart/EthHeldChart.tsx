import type { JSX } from 'react';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import type { MarkLineConfig } from '@/components/Charts/MultiLine/MultiLine.types';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { formatDayLabel, toUtcDate } from '@/utils/time';
import { chainColor, coversChain, custodyName, ethHeldByDay } from '@/pages/ethereum/bridges/utils/bridges';

import type { EthHeldChartProps } from './EthHeldChart.types';

/** Changes that can move funds or stop withdrawals; owner, admin and config changes stay on the Changes page */
const MARKED = new Set(['upgrade', 'custody', 'pause', 'unpause']);

/**
 * ETH each bridge held at the end of each day, one line per chain, with a dashed line on each day a contract of a
 * shown chain was upgraded, paused or unpaused, or moved custody, labelled with the chains it changed
 */
export function EthHeldChart({ escrow, changes, days, chains }: EthHeldChartProps): JSX.Element {
  const themeColors = useThemeColors();
  const held = ethHeldByDay(escrow);
  const labels = days.map(formatDayLabel);
  const changed = new Map<string, Set<string>>();
  for (const change of changes) {
    if (!change.block_date_time || !MARKED.has(change.change_type ?? '')) continue;
    const label = formatDayLabel(toUtcDate(change.block_date_time));
    const names = changed.get(label) ?? new Set<string>();
    chains.filter(chain => coversChain(change, chain)).forEach(chain => names.add(custodyName(chain)));
    if (names.size) changed.set(label, names);
  }
  const markLines: MarkLineConfig[] = [...changed]
    .filter(([label]) => labels.includes(label))
    .map(([label, names]) => ({ xValue: label, label: [...names].join(' · '), color: themeColors.muted }));

  return (
    <PopoutCard
      title="ETH held by bridge"
      subtitle={
        markLines.length
          ? 'End of each day (UTC). Dashed lines mark upgrades, pauses and custody moves'
          : 'End of each day (UTC)'
      }
      anchorId="eth-held"
      modalSize="full"
    >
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
          xAxis={{ type: 'category', labels }}
          yAxis={{ name: 'ETH', min: 0 }}
          markLines={markLines}
          height={inModal ? 600 : 360}
          showLegend
          legendPosition="top"
          enableDataZoom
        />
      )}
    </PopoutCard>
  );
}
