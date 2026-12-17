import type { JSX } from 'react';

import { MiniStat } from '@/components/DataDisplay/MiniStat';
import { Card } from '@/components/Layout/Card';

import type { LayerZeroCardProps } from './LayerZeroCard.types';

/**
 * LayerZero packets into Ethereum over the window: committed (all its required DVNs and enough of its optional
 * DVNs have verified it), delivered, and alerts of failed deliveries
 */
export function LayerZeroCard({ rows }: LayerZeroCardProps): JSX.Element {
  const sum = (field: 'committed_count' | 'delivered_count' | 'lz_receive_alert_count'): string =>
    rows.reduce((total, row) => total + (row[field] ?? 0), 0).toLocaleString('en-US');
  return (
    <Card
      title="LayerZero messages into Ethereum"
      subtitle="Last 30 days. A packet is committed once all its required DVNs and enough of its optional DVNs have verified it. Delivered includes packets the app cleared without running"
    >
      <div className="grid grid-cols-3 items-start gap-4">
        <MiniStat label="Committed" value={sum('committed_count')} />
        <MiniStat label="Delivered" value={sum('delivered_count')} />
        <MiniStat label="Failed delivery alerts" value={sum('lz_receive_alert_count')} />
      </div>
    </Card>
  );
}
