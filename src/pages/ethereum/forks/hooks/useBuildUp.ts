import { useMemo } from 'react';
import { useVersionCounts } from '@/pages/ethereum/clients/hooks/useVersionCounts';
import type { VersionCount } from '@/pages/ethereum/clients/utils/client-versions';
import {
  BLOCK_WINDOW_HOURS,
  releaseState,
  type RequiredRelease,
  type TrendPoint,
} from '@/pages/ethereum/forks/utils/required-releases';
import { buildUp, type BuildUpBand, type GroupedBy } from '@/pages/ethereum/forks/utils/stake-groups';

interface UseBuildUpResult {
  bands: BuildUpBand[];
  isLoading: boolean;
  error: Error | null;
}

/**
 * How the updated share built up over `trend`, by client or by operator. `clientRows` are the blocks the trend counts; operators are
 * loaded only for the versions among them that are updated, a small part of the operators' table.
 */
export function useBuildUp(
  release: RequiredRelease,
  trend: readonly TrendPoint[],
  clientRows: VersionCount[],
  by: GroupedBy
): UseBuildUpResult {
  const versions = useMemo(
    () =>
      [
        ...new Set(
          clientRows.flatMap(row => {
            const version = row.version ?? row.stated;
            return version && releaseState(row, release) === 'updated' ? [version] : [];
          })
        ),
      ].sort(),
    [clientRows, release]
  );
  const operators = useVersionCounts({
    grain: 'entity-hourly',
    layer: 'consensus',
    versions,
    from: trend[0] ? trend[0].time - BLOCK_WINDOW_HOURS * 3600 : 0,
    to: trend.at(-1)?.time ?? 0,
    enabled: by === 'operator' && trend.length > 0 && versions.length > 0,
    retry: 3,
  });
  const rows = by === 'client' ? clientRows : operators.rows;
  const bands = useMemo(() => buildUp(trend, rows, release, by), [trend, rows, release, by]);
  return {
    bands,
    isLoading: by === 'operator' && operators.isLoading,
    error: by === 'operator' ? operators.error : null,
  };
}
