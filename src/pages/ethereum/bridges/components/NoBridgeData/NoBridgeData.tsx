import type { JSX } from 'react';

import { Alert } from '@/components/Feedback/Alert';

import type { NoBridgeDataProps } from './NoBridgeData.types';

/** Shown when a Bridges page has nothing to show; the bridge tables cover mainnet only */
export function NoBridgeData({ reason }: NoBridgeDataProps): JSX.Element {
  return (
    <Alert
      variant="info"
      title="No bridge data on this network"
      description={reason === 'network' ? 'Lab tracks rollup bridges on Ethereum mainnet.' : undefined}
    />
  );
}
