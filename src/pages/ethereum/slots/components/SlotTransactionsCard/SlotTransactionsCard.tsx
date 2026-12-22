import { useMemo, type JSX, type ReactNode } from 'react';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import type { SlotTransaction } from '@/pages/ethereum/slots/hooks/useSlotExecution';
import { getDataVizColors } from '@/utils';

/** The gas each of the block's transactions paid for, in block order, with the failed ones marked */
export function SlotTransactionsCard({
  transactions,
  footer,
}: {
  transactions: SlotTransaction[];
  footer?: ReactNode;
}): JSX.Element {
  const themeColors = useThemeColors();
  const { DATA_COLORS } = getDataVizColors();
  const ordered = useMemo(() => [...transactions].sort((a, b) => a.index - b.index), [transactions]);
  const failed = ordered.filter(t => t.failed).length;

  return (
    <PopoutCard
      title={`${ordered.length.toLocaleString('en-US')} ${ordered.length === 1 ? 'transaction' : 'transactions'}, ${failed ? failed.toLocaleString('en-US') : 'none'} failed`}
      subtitle="Gas each one paid for, in block order"
      anchorId="transactions"
      downloadFilename="slot-transactions"
      modalSize="full"
    >
      {({ inModal }) => (
        <>
          <MultiLineChart
            series={[
              {
                name: 'Succeeded',
                data: ordered.map(t => (t.failed ? null : t.gasUsed)),
                color: DATA_COLORS.blue,
                seriesType: 'bar',
                stack: 'gas',
                barMaxWidth: 24,
              },
              {
                name: 'Failed',
                data: ordered.map(t => (t.failed ? t.gasUsed : null)),
                color: themeColors.danger,
                seriesType: 'bar',
                stack: 'gas',
                barMaxWidth: 24,
              },
            ]}
            xAxis={{
              type: 'category',
              labels: ordered.map(t => String(t.index)),
              tooltipLabels: ordered.map(t => `Transaction ${t.index}, ${t.hash.slice(0, 10)}…`),
            }}
            yAxis={{ name: 'Gas', min: 0, valueDecimals: 0 }}
            height={inModal ? 560 : 220}
            showLegend={failed > 0}
            legendPosition="top"
          />
          {footer && !inModal && <div className="mt-4 border-t border-border pt-3">{footer}</div>}
        </>
      )}
    </PopoutCard>
  );
}
