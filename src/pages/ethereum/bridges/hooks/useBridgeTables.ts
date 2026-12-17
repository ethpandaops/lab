import { useBounds } from '@/hooks/useBounds';
import { useNetwork } from '@/hooks/useNetwork';

/**
 * Which of a Bridges page's tables have rows on the current network. A table has rows once CBT has processed an
 * interval of it, which is when the bounds list it; a scheduled table is checked through the incremental table it
 * reads. `status` is `missing` when none has rows, which is every network but mainnet, and `error` while the bounds
 * can't be read; the app keeps retrying them, so it turns `ready` or `missing` once they load.
 */
export function useBridgeTables(tables: readonly string[]): {
  status: 'loading' | 'error' | 'missing' | 'ready';
  has: (table: string) => boolean;
} {
  const { currentNetwork } = useNetwork();
  const bounds = useBounds();
  const has = (table: string): boolean => !!bounds.data?.[table];
  if (!currentNetwork || (bounds.isPending && bounds.failureCount === 0)) return { status: 'loading', has };
  if (!bounds.data) return { status: 'error', has };
  return { status: tables.some(has) ? 'ready' : 'missing', has };
}
