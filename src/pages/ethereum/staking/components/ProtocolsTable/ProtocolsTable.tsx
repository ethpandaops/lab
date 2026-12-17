import type { JSX } from 'react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';

import { Table } from '@/components/Lists/Table';
import type { Column } from '@/components/Lists/Table/Table.types';
import {
  formatAge,
  formatAmount,
  formatApr,
  formatSignedEth,
  type GateState,
  type ProtocolSummary,
} from '@/pages/ethereum/staking/utils/staking';

import type { ProtocolsTableProps } from './ProtocolsTable.types';

const DASH = <span className="text-muted">-</span>;
const INDEXING = <span className="text-muted">Indexing</span>;

/** Placeholder for a missing value: Indexing while its history is being indexed, else a dash */
const empty = (gate: GateState): JSX.Element => (gate === 'indexing' ? INDEXING : DASH);
const HIDE_SM = 'hidden sm:table-cell';

function muted(label: string, reason: string): JSX.Element {
  return (
    <span className="text-muted" title={reason}>
      {label}
    </span>
  );
}

/**
 * One row per liquid staking protocol with its latest exchange rate, APR, withdrawal queue and recent net flow. Each
 * row opens the protocol's tab, keeping the range.
 */
export function ProtocolsTable({ summaries, nowMs }: ProtocolsTableProps): JSX.Element {
  const navigate = useNavigate();
  const search = useSearch({ from: '/ethereum/staking/' });

  const columns: Column<ProtocolSummary>[] = [
    {
      header: 'Protocol',
      accessor: s => (
        <Link
          to="/ethereum/staking"
          search={{ ...search, tab: s.protocol.id }}
          replace
          resetScroll={false}
          className="font-medium text-primary hover:underline"
          onClick={e => e.stopPropagation()}
        >
          {s.protocol.name}
        </Link>
      ),
    },
    {
      header: 'Exchange rate',
      accessor: s =>
        s.rate?.share_rate === undefined ? (
          empty(s.rates)
        ) : (
          <>
            {s.rate.share_rate.toFixed(4)}{' '}
            <span className="text-muted">
              {s.protocol.rateBase} per {s.protocol.rateToken}
            </span>
          </>
        ),
      headerClassName: HIDE_SM,
      cellClassName: `${HIDE_SM} text-foreground`,
    },
    { header: '7d APR', accessor: s => (s.rate ? formatApr(s.rate.apr_7d) : empty(s.rates)) },
    {
      header: '30d APR',
      accessor: s => (s.rate ? formatApr(s.rate.apr_30d) : empty(s.rates)),
      headerClassName: HIDE_SM,
      cellClassName: `${HIDE_SM} text-foreground`,
    },
    {
      header: 'Unfinalized withdrawals',
      accessor: s => {
        if (s.protocol.noQueue) return muted(s.protocol.noQueue.label, s.protocol.noQueue.reason);
        return s.queue ? formatAmount(s.queue.openAmount, s.protocol.token) : empty(s.flows);
      },
    },
    {
      header: 'Oldest request',
      accessor: s => {
        if (s.protocol.noQueue) return DASH;
        return s.queue?.oldestOpen ? formatAge(s.queue.oldestOpen, nowMs) : empty(s.flows);
      },
      headerClassName: HIDE_SM,
      cellClassName: `${HIDE_SM} text-foreground`,
    },
    {
      header: 'Net flow, 30d',
      accessor: s => {
        if (s.protocol.noFlows) return muted('Not onchain', s.protocol.noFlows);
        return s.netFlow === null ? empty(s.flows) : formatSignedEth(s.netFlow);
      },
      headerClassName: HIDE_SM,
      cellClassName: `${HIDE_SM} text-foreground`,
    },
  ];

  return (
    <Table
      data={summaries}
      columns={columns}
      variant="nested"
      getRowKey={s => s.protocol.id}
      onRowClick={s =>
        navigate({
          to: '/ethereum/staking',
          search: { ...search, tab: s.protocol.id },
          replace: true,
          resetScroll: false,
        })
      }
    />
  );
}
