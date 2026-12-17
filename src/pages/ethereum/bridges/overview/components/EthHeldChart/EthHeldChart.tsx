import type { JSX } from 'react';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import type { MarkLineConfig } from '@/components/Charts/MultiLine/MultiLine.types';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { formatDayLabel, toUtcDate } from '@/utils/time';
import { changeEvents } from '@/pages/ethereum/bridges/changes/utils/changes';
import { chainColor, custodyName, ethHeldByDay } from '@/pages/ethereum/bridges/utils/bridges';

import type { EthHeldChartProps } from './EthHeldChart.types';

/**
 * ETH each bridge held at the end of each day, one line per chain, with a dashed line on each day a shown chain had a
 * change that can move funds, change which withdrawals pay out, or stop or restart them, labelled with the chains it changed
 */
export function EthHeldChart({ escrow, changes, days, chains }: EthHeldChartProps): JSX.Element {
  const themeColors = useThemeColors();
  const held = ethHeldByDay(escrow);
  const labels = days.map(formatDayLabel);
  const changed = new Map<string, Set<string>>();
  for (const event of changeEvents(changes, undefined)) {
    if (!event.affectsFunds) continue;
    const label = formatDayLabel(toUtcDate(event.time));
    const names = changed.get(label) ?? new Set<string>();
    chains.filter(chain => event.chains.includes(chain)).forEach(chain => names.add(custodyName(chain)));
    if (names.size) changed.set(label, names);
  }
  const markLines: MarkLineConfig[] = [...changed]
    .filter(([label]) => labels.includes(label))
    .map(([label, names]) => ({ xValue: label, label: [...names].join(' · '), color: themeColors.muted }));

  return (
    <PopoutCard
      title="ETH held by bridge"
      subtitle={markLines.length ? 'Daily, UTC. Dashed lines mark changes that affect funds' : 'Daily, UTC'}
      modalDescription="ETH each bridge held at the end of each UTC day. A dashed line marks a day with a change that can move funds, change which withdrawals pay out, or stop or restart them: a pause or unpause, a custody move, any proof system change, an upgrade of a contract that holds funds or decides withdrawals, or a new owner, admin, role or guardian on one of those or on a contract that can upgrade them."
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
