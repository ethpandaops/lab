import { type JSX, useMemo } from 'react';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Alert } from '@/components/Feedback/Alert';
import { Table } from '@/components/Lists/Table';
import { ClientLogo } from '@/components/Ethereum/ClientLogo';
import { ShareValue } from '@/pages/ethereum/consensus/epoch-boundary/components/ShareValue';
import {
  MIN_SAMPLE,
  clientOutcomes,
  failures,
  formatRate,
  formatRatio,
  slot0FailuresBySource,
  type ClientOutcomes,
  type OutcomeCounts,
  type OutcomeRow,
} from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

const rate = (num: number, den: number): string => formatRate(num, den) ?? 'n/a';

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

interface ClientOutcomesCardProps {
  rows: OutcomeRow[];
  networkLabel: string;
  /** How often an inferred client matched the block's own graffiti on this network, when measured */
  agreement: number | undefined;
  isLoading: boolean;
  error: Error | null;
}

/** Approximate orphaned or empty slot-0 proposals per proposer client, with each client's coverage */
export function ClientOutcomesCard({
  rows,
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
                accessor: clientName,
              },
              {
                header: 'Slot 0',
                accessor: row => <ShareValue num={failures(row.slot0)} den={row.slot0.slots} />,
                cellClassName: 'text-right tabular-nums',
                headerClassName: 'text-right',
              },
              {
                header: 'Slots 2–31',
                accessor: row => (row.rest.slots < MIN_SAMPLE ? 'too few' : rate(failures(row.rest), row.rest.slots)),
                cellClassName: 'text-right text-muted tabular-nums',
                headerClassName: 'text-right',
              },
              {
                header: 'Ratio',
                accessor: row => ratio(row.slot0, row.rest),
                cellClassName: 'text-right text-foreground tabular-nums',
                headerClassName: 'text-right',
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
