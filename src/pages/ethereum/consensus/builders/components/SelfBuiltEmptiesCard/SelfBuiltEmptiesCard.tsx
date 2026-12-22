import type { JSX } from 'react';

import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Table } from '@/components/Lists/Table';
import { useSelfBuiltEmpties } from '@/pages/ethereum/consensus/builders/hooks/useSelfBuiltEmpties';
import {
  LIDO,
  LIDO_NOTE,
  selfBuiltByOperator,
  type EmptyCount,
  type PayloadSender,
  type SelfBuiltRow,
} from '@/pages/ethereum/consensus/builders/utils/builders';
import { EntityName } from '@/pages/ethereum/entities/components/EntityName';
import { StakalyticsCredit } from '@/pages/ethereum/entities/components/StakalyticsCredit';
import { useValidatorLabels } from '@/pages/ethereum/entities/hooks/useValidatorLabels';
import { formatShare } from '@/utils';
import { spanLabel } from '@/utils/glamsterdam';

interface SelfBuiltEmptiesCardProps {
  /** The complete UTC days the card covers, oldest first */
  days: string[];
  /** Every payload sender's blocks over those days; undefined until they have loaded */
  senders: PayloadSender[] | undefined;
}

/** Self-built blocks that landed without their payload, by the operator that proposed them */
export function SelfBuiltEmptiesCard({ days, senders }: SelfBuiltEmptiesCardProps): JSX.Element | null {
  const { data, isLoading, error } = useSelfBuiltEmpties(days);
  const total = (selfBuilt: boolean): EmptyCount =>
    (senders ?? [])
      .filter(s => (s.sender === null) === selfBuilt)
      .reduce((a, s) => ({ empty: a.empty + s.all.empty, blocks: a.blocks + s.all.blocks }), { empty: 0, blocks: 0 });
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
  if (!first || !last || (senders && own.blocks === 0)) return null;

  return (
    <Card
      title="Self-built blocks left empty, by operator"
      subtitle={`Empty: the block landed without its payload. ${spanLabel({ from: first, to: last })}`}
      allowContentOverflow
    >
      {error ? (
        <Alert variant="error" title="Could not load self-built blocks" description={error.message} />
      ) : isLoading || !senders ? (
        <LoadingContainer className="h-60" />
      ) : own.empty === 0 ? (
        <p className="text-sm text-muted">Every self-built block kept its payload.</p>
      ) : (
        <div className="flex flex-col gap-4">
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
                    <span className="flex flex-col">
                      <EntityName
                        id={row.operator}
                        group="operator"
                        labels={labels}
                        className={row.operator === 'unknown' ? 'text-muted' : 'text-foreground'}
                      />
                      {row.operator === LIDO && <span className="text-xs text-muted">{LIDO_NOTE}</span>}
                    </span>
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
                      {row.empty.toLocaleString()} of {row.blocks.toLocaleString()}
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
          {external.blocks > 0 && (
            <p className="text-xs/5 text-muted">
              Blocks from builders: {formatShare(external.empty / external.blocks, 2)} empty
            </p>
          )}
          <StakalyticsCredit />
        </div>
      )}
    </Card>
  );
}
