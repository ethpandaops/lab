import type { JSX } from 'react';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import type { MarkLineConfig } from '@/components/Charts/MultiLine/MultiLine.types';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { formatDayLabel, toUtcDate } from '@/utils/time';
import { chainColor, chainName, ethHeldByDay } from '@/pages/ethereum/bridges/utils/bridges';

import type { EthHeldChartProps } from './EthHeldChart.types';

/** Changes that can move funds or stop withdrawals; owner, admin and config changes stay on the Changes page */
const MARKED = new Set(['upgrade', 'custody', 'pause', 'unpause']);

/**
 * ETH each bridge held at the end of each day, one line per chain, with a mark on each day a contract of a shown chain
 * was upgraded, paused or unpaused, or moved custody. Chains whose contracts hold no ETH of their own draw no line.
 */
export function EthHeldChart({ escrow, changes, days, chains }: EthHeldChartProps): JSX.Element {
  const themeColors = useThemeColors();
  const held = ethHeldByDay(escrow);
  const labels = days.map(formatDayLabel);
  const drawn = chains.filter(chain => days.some(day => held.get(day)?.has(chain)));

  const changedChains = new Map<string, Set<string>>();
  for (const change of changes) {
    if (!change.block_date_time || !MARKED.has(change.change_type ?? '')) continue;
    const covered = [change.chain, ...(change.shared_with ?? [])].filter(
      (chain): chain is (typeof chains)[number] => !!chain && chains.includes(chain as (typeof chains)[number])
    );
    if (!covered.length) continue;
    const label = formatDayLabel(toUtcDate(change.block_date_time));
    const set = changedChains.get(label) ?? new Set<string>();
    covered.forEach(chain => set.add(chainName(chain)));
    changedChains.set(label, set);
  }
  const markLines: MarkLineConfig[] = [...changedChains]
    .filter(([label]) => labels.includes(label))
    .map(([label, names]) => ({
      xValue: label,
      label: [...names].join(' · '),
      color: themeColors.muted,
    }));

  return (
    <PopoutCard
      title="ETH held by bridge"
      subtitle="End of each day (UTC). Dashed lines mark upgrades, pauses and custody moves"
      anchorId="eth-held"
      modalSize="full"
    >
      {({ inModal }) => (
        <MultiLineChart
          series={drawn.map(chain => ({
            name: chainName(chain),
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
