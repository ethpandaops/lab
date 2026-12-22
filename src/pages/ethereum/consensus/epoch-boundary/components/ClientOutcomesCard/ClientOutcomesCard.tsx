import { type JSX, useMemo } from 'react';
import type { DimValidatorLabel } from '@/api/types.gen';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Alert } from '@/components/Feedback/Alert';
import { Table } from '@/components/Lists/Table';
import { ClientLogo } from '@/components/Ethereum/ClientLogo';
import { EntityName } from '@/pages/ethereum/entities/components/EntityName';
import { ShareValue } from '@/pages/ethereum/consensus/epoch-boundary/components/ShareValue';
import {
  MIN_SAMPLE,
  clientOutcomes,
  failures,
  formatRatio,
  without,
  type ClientOutcomes,
  type ClientTopOperator,
  type OutcomeCounts,
  type OutcomeRow,
} from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

/** Slot 0 against slots 2–31, or a dash below the sample floor */
function ratio(slot0: OutcomeCounts, rest: OutcomeCounts): string {
  if (slot0.slots < MIN_SAMPLE || rest.slots < MIN_SAMPLE) return '–';
  return formatRatio(failures(slot0) / slot0.slots, failures(rest) / rest.slots) ?? '–';
}

/** A client's name, or the row of proposals without a client */
function clientName(row: ClientOutcomes): JSX.Element {
  return row.client === 'unknown' ? (
    <span className="text-sm text-muted">No client</span>
  ) : (
    <span className="flex items-center gap-2 text-sm text-foreground capitalize">
      <ClientLogo client={row.client} size={16} noLink decorative />
      {row.client}
    </span>
  );
}

/** A client's largest failing operator and its count of the client's slot-0 failures */
function TopOperator({
  client,
  top,
  labels,
}: {
  client: ClientOutcomes;
  top: ClientTopOperator;
  labels: ReadonlyMap<string, DimValidatorLabel>;
}): JSX.Element {
  return (
    <span className="flex flex-col">
      <EntityName id={top.operator} group="operator" labels={labels} className="text-xs sm:text-sm" />
      <span className="text-xs text-muted tabular-nums">
        {failures(top.slot0).toLocaleString()} of {failures(client.slot0).toLocaleString()}
      </span>
    </span>
  );
}

interface ClientOutcomesCardProps {
  rows: OutcomeRow[];
  topOperators: Map<string, ClientTopOperator>;
  operatorLabels: ReadonlyMap<string, DimValidatorLabel>;
  gloas: boolean;
  isLoading: boolean;
  error: Error | null;
}

/** Approximate orphaned or empty slot-0 proposals per proposer client, with each client's largest operator */
export function ClientOutcomesCard({
  rows,
  topOperators,
  operatorLabels,
  gloas,
  isLoading,
  error,
}: ClientOutcomesCardProps): JSX.Element {
  const clients = useMemo(() => clientOutcomes(rows), [rows]);

  return (
    <Card
      title={`${gloas ? 'Orphaned or empty' : 'Orphaned'} at slot 0, by client*`}
      subtitle="*Approximate, read from graffiti"
    >
      {error ? (
        <Alert variant="error" title="Could not load clients" description={error.message} />
      ) : isLoading ? (
        <LoadingContainer className="h-80" />
      ) : clients.length === 0 ? (
        <p className="text-sm text-muted">No per-client data for these days yet.</p>
      ) : (
        <Table<ClientOutcomes>
          variant="nested"
          data={clients}
          getRowKey={row => row.client}
          columns={[
            {
              header: 'Client',
              accessor: row => (
                <span className="flex flex-col gap-1">
                  {clientName(row)}
                  {topOperators.get(row.client) && (
                    <span className="sm:hidden">
                      <TopOperator client={row} top={topOperators.get(row.client)!} labels={operatorLabels} />
                    </span>
                  )}
                </span>
              ),
            },
            {
              header: 'Slot 0',
              accessor: row => <ShareValue num={failures(row.slot0)} den={row.slot0.slots} />,
              cellClassName: 'tabular-nums',
            },
            {
              header: 'Slots 2–31',
              accessor: row => <ShareValue num={failures(row.rest)} den={row.rest.slots} />,
              cellClassName: 'hidden tabular-nums sm:table-cell',
              headerClassName: 'hidden sm:table-cell',
            },
            {
              header: 'Ratio',
              accessor: row => ratio(row.slot0, row.rest),
              cellClassName: 'text-right font-semibold text-foreground tabular-nums',
              headerClassName: 'text-right',
            },
            {
              header: 'Largest operator',
              accessor: row => {
                const top = topOperators.get(row.client);
                return top ? (
                  <TopOperator client={row} top={top} labels={operatorLabels} />
                ) : (
                  <span className="text-muted">–</span>
                );
              },
              cellClassName: 'hidden sm:table-cell',
              headerClassName: 'hidden sm:table-cell',
            },
            {
              header: 'Ratio without it',
              accessor: row => {
                const top = topOperators.get(row.client);
                return top ? ratio(without(row.slot0, top.slot0), without(row.rest, top.rest)) : '–';
              },
              cellClassName: 'hidden text-right tabular-nums sm:table-cell',
              headerClassName: 'hidden text-right sm:table-cell',
            },
          ]}
        />
      )}
    </Card>
  );
}
