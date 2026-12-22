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
  formatRate,
  formatRatio,
  slot0FailuresBySource,
  without,
  type ClientOutcomes,
  type ClientTopOperator,
  type OutcomeCounts,
  type OutcomeRow,
} from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

const rate = (num: number, den: number): string => formatRate(num, den) ?? 'n/a';

/** Slot 0 against slots 2–31, or a dash below the sample floor */
function ratio(slot0: OutcomeCounts, rest: OutcomeCounts): string {
  if (slot0.slots < MIN_SAMPLE || rest.slots < MIN_SAMPLE) return '–';
  return formatRatio(failures(slot0) / slot0.slots, failures(rest) / rest.slots) ?? '–';
}

/** The ratio of a client without its largest operator, or a dash without one */
const ratioWithout = (row: ClientOutcomes, top: ClientTopOperator | undefined): string =>
  top ? ratio(without(row.slot0, top.slot0), without(row.rest, top.rest)) : '–';

/** A column header whose second line names the second line of a phone's cells */
const stackedHeader = (first: string, second: string): JSX.Element => (
  <>
    {first}
    <span className="block font-normal sm:hidden">{second}</span>
  </>
);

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
    <span className="flex gap-x-2 sm:flex-col">
      <EntityName id={top.operator} group="operator" labels={labels} className="text-xs sm:text-sm" />
      <span className="text-xs text-muted tabular-nums">
        {failures(top.slot0).toLocaleString()} of {failures(client.slot0).toLocaleString()}
        <span className="max-sm:hidden"> failures</span>
      </span>
    </span>
  );
}

interface ClientOutcomesCardProps {
  rows: OutcomeRow[];
  topOperators: Map<string, ClientTopOperator>;
  operatorLabels: ReadonlyMap<string, DimValidatorLabel>;
  networkLabel: string;
  /** How often an inferred client matched the block's own graffiti on this network, when measured */
  agreement: number | undefined;
  isLoading: boolean;
  error: Error | null;
}

/** Approximate orphaned or empty slot-0 proposals per proposer client, with each client's coverage and largest operator */
export function ClientOutcomesCard({
  rows,
  topOperators,
  operatorLabels,
  networkLabel,
  agreement,
  isLoading,
  error,
}: ClientOutcomesCardProps): JSX.Element {
  const clients = useMemo(() => clientOutcomes(rows), [rows]);
  const bySource = useMemo(() => slot0FailuresBySource(rows), [rows]);
  const totalFailures = bySource.graffiti + bySource.inferred + bySource.none;

  return (
    <Card
      title="By client*"
      subtitle="Approximate. Orphaned or empty proposals by the consensus client the proposer runs."
    >
      {error ? (
        <Alert variant="error" title="Could not load the per-client rollups" description={error.message} />
      ) : isLoading ? (
        <LoadingContainer className="h-166 lg:h-144" />
      ) : clients.length === 0 ? (
        <p className="text-sm text-muted">No per-client data for these days yet.</p>
      ) : (
        <div className="flex flex-col gap-4">
          {totalFailures > 0 && (
            <p className="text-sm text-muted">
              Of {totalFailures.toLocaleString()} orphaned or empty slot-0 proposals,{' '}
              <span className="text-foreground">{rate(bySource.graffiti, totalFailures)}</span> name their client in
              their own graffiti, <span className="text-foreground">{rate(bySource.inferred, totalFailures)}</span> take
              it from an earlier block and <span className="text-foreground">{rate(bySource.none, totalFailures)}</span>{' '}
              have none.
            </p>
          )}
          <Table<ClientOutcomes>
            variant="nested"
            data={clients}
            getRowKey={row => row.client}
            columns={[
              {
                header: stackedHeader('Client', 'Largest operator’s failures'),
                accessor: row => (
                  <span className="flex flex-col">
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
                header: stackedHeader('Ratio', 'Without it'),
                accessor: row => (
                  <>
                    {ratio(row.slot0, row.rest)}
                    {topOperators.get(row.client) && (
                      <span className="block text-xs font-normal text-muted sm:hidden">
                        {ratioWithout(row, topOperators.get(row.client))}
                      </span>
                    )}
                  </>
                ),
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
                accessor: row => ratioWithout(row, topOperators.get(row.client)),
                cellClassName: 'hidden text-right tabular-nums sm:table-cell',
                headerClassName: 'hidden text-right sm:table-cell',
              },
            ]}
          />
          <p className="text-xs text-muted">
            * Clients come from graffiti: the block&apos;s own, else the validator&apos;s latest client graffiti within
            365 days.
            {agreement !== undefined &&
              ` On ${networkLabel} the two agree ${(agreement * 100).toFixed(1)}% of the time (canonical slot-0 blocks, Dec 2025 to Dec 2026).`}
          </p>
        </div>
      )}
    </Card>
  );
}
