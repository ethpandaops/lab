import { type JSX, useMemo } from 'react';
import clsx from 'clsx';
import type { DimValidatorLabel, FctSlotPayloadOutcomeByClientDaily } from '@/api/types.gen';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Alert } from '@/components/Feedback/Alert';
import { Table } from '@/components/Lists/Table';
import { ClientLogo } from '@/components/Ethereum/ClientLogo';
import { EntityName } from '@/pages/ethereum/entities/components/EntityName';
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
} from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

const rate = (num: number, den: number): string => formatRate(num, den) ?? 'n/a';

/** Slot 0 against slots 2–31, or a dash below the sample floor */
function ratio(slot0: OutcomeCounts, rest: OutcomeCounts): string {
  if (slot0.slots < MIN_SAMPLE || rest.slots < MIN_SAMPLE) return '–';
  return formatRatio(failures(slot0) / slot0.slots, failures(rest) / rest.slots) ?? '–';
}

/** A failure share over its counts, or the counts alone below the sample floor */
function ShareValue({ counts }: { counts: OutcomeCounts }): JSX.Element {
  const low = counts.slots < MIN_SAMPLE;
  return (
    <span className="flex flex-col">
      <span className={clsx('text-xs sm:text-sm', low ? 'text-muted' : 'font-semibold text-foreground')}>
        {low ? 'too few' : rate(failures(counts), counts.slots)}
      </span>
      <span className="text-xs text-muted tabular-nums">
        {failures(counts).toLocaleString()} of {counts.slots.toLocaleString()}
      </span>
    </span>
  );
}

/** A client's name and slot-0 coverage, or the row of proposals without a client */
function clientName(row: ClientOutcomes): JSX.Element {
  return row.client === 'unknown' ? (
    <span className="flex flex-col">
      <span className="text-sm text-muted">No client</span>
      <span className="text-xs text-muted">No graffiti names one</span>
    </span>
  ) : (
    <span className="flex flex-col gap-0.5">
      <span className="flex items-center gap-2 text-sm text-foreground capitalize">
        <ClientLogo client={row.client} size={16} noLink />
        {row.client}
      </span>
      {row.slot0.slots > 0 && (
        <>
          <span className="text-xs text-muted tabular-nums">
            {rate(row.slot0Sources.graffiti, row.slot0.slots)} own graffiti
          </span>
          <span className="text-xs text-muted tabular-nums">
            {rate(row.slot0Sources.inferred, row.slot0.slots)} inferred
          </span>
        </>
      )}
    </span>
  );
}

/** A client's largest failing operator, its share of the client's slot-0 failures, and the client's ratio without it */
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
      <EntityName id={top.operator} group="operator" labels={labels} className="text-sm" />
      <span className="text-xs text-muted tabular-nums">
        {rate(failures(top.slot0), failures(client.slot0))} of failures
      </span>
      <span className="text-xs text-muted tabular-nums">
        without it {ratio(without(client.slot0, top.slot0), without(client.rest, top.rest))}
      </span>
    </span>
  );
}

interface ClientOutcomesCardProps {
  rows: FctSlotPayloadOutcomeByClientDaily[];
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
      subtitle="Approximate. Orphaned or empty slot-0 proposals per consensus client of the proposer, against the same client's slots 2–31."
    >
      {error ? (
        <Alert variant="error" title="Could not load the per-client rollups" description={error.message} />
      ) : isLoading && clients.length === 0 ? (
        <LoadingContainer className="h-80" />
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
                accessor: row => <ShareValue counts={row.slot0} />,
                cellClassName: 'tabular-nums',
              },
              {
                header: 'Slots 2–31',
                accessor: row => <ShareValue counts={row.rest} />,
                cellClassName: 'hidden tabular-nums sm:table-cell',
                headerClassName: 'hidden sm:table-cell',
              },
              {
                header: '×',
                accessor: row => ratio(row.slot0, row.rest),
                cellClassName: 'text-right tabular-nums',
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
            ]}
          />
          <p className="text-xs text-muted">
            * Approximate. Clients come from graffiti: the block&apos;s own graffiti, else the validator&apos;s latest
            earlier client graffiti within 365 days.{' '}
            {agreement !== undefined &&
              `On ${networkLabel}, an inferred client matched the block's own graffiti ${(agreement * 100).toFixed(1)}% of the time (canonical slot-0 blocks, Dec 2025 to Dec 2026). `}
            Graffiti is optional, so No client counts the proposals no graffiti names. The largest operator&apos;s share
            is of the client&apos;s orphaned or empty slot-0 proposals, and &quot;without it&quot; compares the
            client&apos;s slot 0 and slots 2–31 with that operator taken out.
          </p>
        </div>
      )}
    </Card>
  );
}
