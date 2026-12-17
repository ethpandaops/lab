import type { JSX } from 'react';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { formatDayLabel } from '@/utils/time';
import { chainColor, chainName } from '@/pages/ethereum/bridges/utils/bridges';

import type { VerifierCallsChartProps } from './VerifierCallsChart.types';

/** Systems drawn on their own; the rest are summed into one line */
const SHOWN = 5;
const OTHER = '';

/** Calls into proof verifiers per day, one line per listed bridge system on the call path, busiest first */
export function VerifierCallsChart({ rows: allRows, days }: VerifierCallsChartProps): JSX.Element {
  const rows = allRows.filter(row => row.chain);
  const themeColors = useThemeColors();
  const totals = new Map<string, number>();
  for (const row of rows) totals.set(row.chain ?? OTHER, (totals.get(row.chain ?? OTHER) ?? 0) + (row.call_count ?? 0));
  const ranked = [...totals.keys()]
    .filter(chain => chain !== OTHER)
    .sort((a, b) => (totals.get(b) ?? 0) - (totals.get(a) ?? 0));
  const shown = new Set(ranked.slice(0, SHOWN));
  const lines = [...shown, ...(ranked.length > SHOWN ? [OTHER] : [])];
  const perDay = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const line = shown.has(row.chain ?? OTHER) ? (row.chain ?? OTHER) : OTHER;
    const day = perDay.get(row.day_start_date ?? '') ?? new Map<string, number>();
    day.set(line, (day.get(line) ?? 0) + (row.call_count ?? 0));
    perDay.set(row.day_start_date ?? '', day);
  }

  return (
    <PopoutCard
      title="Proof verifier calls per day"
      subtitle="Each UTC day, by the nearest listed bridge contract on the call path. Calls with none aren't counted"
      anchorId="verifier-calls"
      modalSize="full"
    >
      {({ inModal }) => (
        <MultiLineChart
          series={lines.map(line => ({
            name: line === OTHER ? 'Other listed systems' : chainName(line),
            data: days.map(day => perDay.get(day)?.get(line) ?? 0),
            color: line === OTHER ? themeColors.muted : chainColor(line),
            step: 'middle' as const,
          }))}
          xAxis={{ type: 'category', labels: days.map(formatDayLabel) }}
          yAxis={{ name: 'Calls', min: 0, minInterval: 1 }}
          height={inModal ? 600 : 320}
          showLegend
          legendPosition="top"
        />
      )}
    </PopoutCard>
  );
}
