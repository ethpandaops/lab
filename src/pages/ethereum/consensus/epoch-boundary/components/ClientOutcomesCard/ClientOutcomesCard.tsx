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
  type ClientOutcomes,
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

interface ClientOutcomesCardProps {
  rows: OutcomeRow[];
  gloas: boolean;
  isLoading: boolean;
  error: Error | null;
}

/** Approximate orphaned or empty slot-0 proposals per proposer client */
export function ClientOutcomesCard({ rows, gloas, isLoading, error }: ClientOutcomesCardProps): JSX.Element {
  const clients = useMemo(() => clientOutcomes(rows), [rows]);

  return (
    <Card
      title={`${gloas ? 'Orphaned or empty' : 'Orphaned'} at slot 0, by client*`}
      subtitle="*Approximate, read from graffiti"
    >
      {error ? (
        <Alert variant="error" title="Could not load clients" description={error.message} />
      ) : isLoading ? (
        <LoadingContainer className="h-140 lg:h-120" />
      ) : clients.length === 0 ? (
        <p className="text-sm text-muted">No per-client data for these days yet.</p>
      ) : (
        <Table<ClientOutcomes>
          variant="nested"
          data={clients}
          getRowKey={row => row.client}
          columns={[
            { header: 'Client', accessor: clientName },
            {
              header: 'Slot 0',
              accessor: row => <ShareValue num={failures(row.slot0)} den={row.slot0.slots} />,
              cellClassName: 'text-right',
              headerClassName: 'text-right',
            },
            {
              header: 'Slots 2–31',
              accessor: ({ rest }) => (
                <span className="flex flex-col text-xs text-muted">
                  <span className="sm:text-sm">
                    {rest.slots < MIN_SAMPLE ? 'too few' : formatRate(failures(rest), rest.slots)}
                  </span>
                  <span className="max-sm:hidden">
                    {failures(rest).toLocaleString()} of {rest.slots.toLocaleString()}
                  </span>
                </span>
              ),
              cellClassName: 'text-right',
              headerClassName: 'text-right',
            },
            {
              header: 'Ratio',
              accessor: row => ratio(row.slot0, row.rest),
              cellClassName: 'text-right text-foreground',
              headerClassName: 'text-right',
            },
          ]}
        />
      )}
    </Card>
  );
}
