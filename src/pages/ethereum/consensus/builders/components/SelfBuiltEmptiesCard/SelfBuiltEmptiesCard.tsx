import type { JSX } from 'react';

import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Table } from '@/components/Lists/Table';
import { useSelfBuiltEmpties } from '@/pages/ethereum/consensus/builders/hooks/useSelfBuiltEmpties';
import {
  selfBuiltByOperator,
  type BuilderRecord,
  type SelfBuiltRow,
} from '@/pages/ethereum/consensus/builders/utils/builders';
import { EntityName } from '@/pages/ethereum/entities/components/EntityName';
import { useValidatorLabels } from '@/pages/ethereum/entities/hooks/useValidatorLabels';
import { formatShare } from '@/utils';
import { rowBucket, spanLabel } from '@/utils/glamsterdam';

interface SelfBuiltEmptiesCardProps {
  /** The complete UTC days the card covers, oldest first */
  days: string[];
  /** Every builder's record over the page's range */
  performance: BuilderRecord[];
}

/** Self-built blocks whose payload never made it on chain, by the operator that proposed them */
export function SelfBuiltEmptiesCard({ days, performance }: SelfBuiltEmptiesCardProps): JSX.Element | null {
  const { data, isLoading, error } = useSelfBuiltEmpties(days);
  const covered = new Set(days);
  const total = (selfBuild: boolean): { empty: number; blocks: number } =>
    performance
      .filter(r => !!r.is_self_build === selfBuild && covered.has(rowBucket(r).slice(0, 10)))
      .reduce((a, r) => ({ empty: a.empty + (r.withheld_count ?? 0), blocks: a.blocks + (r.blocks_won ?? 0) }), {
        empty: 0,
        blocks: 0,
      });
  const own = total(true);
  const external = total(false);
  const rows = data ? selfBuiltByOperator(data.proposers, data.proposals, own) : [];
  const shareOf = (row: SelfBuiltRow): number => (row.blocks > 0 ? row.empty / row.blocks : 0);
  const maxShare = Math.max(...rows.map(shareOf), 0);
  const { labels } = useValidatorLabels(
    'operator_organisation',
    rows.flatMap(row => (row.operator ? [row.operator] : []))
  );
  const first = days[0];
  const last = days.at(-1);
  if (!first || !last || own.blocks === 0) return null;

  return (
    <Card
      title="Self-built blocks left empty, by operator"
      subtitle={
        <>
          Whole days, {spanLabel({ from: first, to: last })}
          {external.blocks > 0 &&
            `. Builders left ${formatShare(external.empty / external.blocks, 2)} of theirs empty.`}
        </>
      }
      allowContentOverflow
    >
      {error ? (
        <Alert variant="error" title="Could not load self-built blocks" description={error.message} />
      ) : isLoading ? (
        <LoadingContainer className="h-60" />
      ) : own.empty === 0 ? (
        <p className="text-sm text-muted">Every self-built block kept its payload.</p>
      ) : (
        <Table<SelfBuiltRow>
          variant="nested"
          data={rows}
          getRowKey={row => row.operator ?? 'everyone-else'}
          columns={[
            {
              header: 'Operator',
              accessor: row =>
                row.operator === null ? (
                  <span className="text-foreground">Everyone else</span>
                ) : (
                  <EntityName
                    id={row.operator}
                    group="operator"
                    labels={labels}
                    className={row.operator === 'unknown' ? 'text-muted' : 'text-foreground'}
                  />
                ),
            },
            {
              header: 'Left empty',
              accessor: row => (
                <span className="flex flex-col">
                  <span className="font-semibold text-foreground">
                    {row.blocks > 0 ? formatShare(shareOf(row), shareOf(row) < 0.01 ? 2 : 1) : 'n/a'}
                  </span>
                  <span className="text-xs text-muted">
                    {row.empty.toLocaleString()} of {row.blocks.toLocaleString()} self-built
                  </span>
                </span>
              ),
              cellClassName: 'tabular-nums',
            },
            {
              header: <span className="sr-only">Share against the highest</span>,
              accessor: row => (
                <span
                  aria-hidden
                  className="block h-1.5 rounded-full bg-warning"
                  style={{ width: `${maxShare > 0 ? (shareOf(row) / maxShare) * 100 : 0}%` }}
                />
              ),
              cellClassName: 'hidden sm:table-cell sm:w-1/2',
              headerClassName: 'hidden sm:table-cell',
            },
          ]}
        />
      )}
    </Card>
  );
}
