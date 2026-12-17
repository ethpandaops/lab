import { useBounds } from '@/hooks/useBounds';
import { useNetwork } from '@/hooks/useNetwork';
import { completeBucketEnd } from '@/utils/time';

/** Bounds at or above this are Unix seconds; below it they are block numbers */
const FIRST_TIMESTAMP = 1_000_000_000;

/** Blocks a table may trail the newest indexed block and still count as current: a day */
const CURRENT_LAG_BLOCKS = 7_200;

const SECONDS_PER_BLOCK = 12;

/**
 * Which of a Bridges page's tables have rows on the current network. A table has rows once CBT has processed an
 * interval of it, which is when the bounds list it; a scheduled table is checked through the incremental table it
 * reads. `status` is `missing` when none has rows, which is every network but mainnet, and `error` while the bounds
 * can't be read; the app keeps retrying them, so it turns `ready` or `missing` once they load. `current` says whether a
 * table has reached within a day of the newest block any table has indexed, so it isn't still filling in its history.
 * `daysWhole` says whether every table has reached the start of the current UTC day, so a rollup built from them has
 * whole days up to yesterday.
 */
export function useBridgeTables(tables: readonly string[]): {
  status: 'loading' | 'error' | 'missing' | 'ready';
  has: (table: string) => boolean;
  current: (table: string) => boolean;
  daysWhole: (tables: readonly string[], nowMs: number) => boolean;
} {
  const { currentNetwork } = useNetwork();
  const bounds = useBounds();
  const has = (table: string): boolean => !!bounds.data?.[table];
  const head = Math.max(
    0,
    ...Object.values(bounds.data ?? {}).flatMap(range => (range && range.max < FIRST_TIMESTAMP ? [range.max] : []))
  );
  const reached = (table: string, lag: number): boolean => (bounds.data?.[table]?.max ?? 0) >= head - lag;
  const current = (table: string): boolean => reached(table, CURRENT_LAG_BLOCKS);
  const daysWhole = (sources: readonly string[], nowMs: number): boolean => {
    const sinceMidnight = (nowMs / 1000 - completeBucketEnd('day', nowMs)) / SECONDS_PER_BLOCK;
    return sources.every(table => reached(table, Math.floor(sinceMidnight)));
  };
  const result = { has, current, daysWhole };
  if (!currentNetwork || (bounds.isPending && bounds.failureCount === 0)) return { status: 'loading', ...result };
  if (!bounds.data) return { status: 'error', ...result };
  return { status: tables.some(has) ? 'ready' : 'missing', ...result };
}
