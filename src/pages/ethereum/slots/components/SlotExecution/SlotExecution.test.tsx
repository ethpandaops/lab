import { describe, expect, it, vi } from 'vitest';
import type { JSX, ReactNode } from 'react';
import { http, HttpResponse } from 'msw';
import type { FctBlockHead } from '@/api/types.gen';
import { NetworkContext } from '@/contexts/NetworkContext';
import type { Bounds } from '@/hooks/useBounds';
import { useSlotEngineTimings } from '@/pages/ethereum/slots/hooks/useSlotEngineTimings';
import { useSlotExecution } from '@/pages/ethereum/slots/hooks/useSlotExecution';
import { render, screen, server, waitFor } from '@/test-utils';
import { gloasNetwork } from '@/test-utils/handlers';
import { slotToTimestamp } from '@/utils/beacon';
import { createQueryClient } from '@/utils/query-client';
import { SlotExecution } from './SlotExecution';

// ECharts draws on a canvas, which jsdom doesn't have
vi.mock('@/components/Charts/MultiLine', () => ({ MultiLineChart: () => null }));

const slotTime = (slot: number): number => slotToTimestamp(slot, gloasNetwork.genesis_time);

/** Slot 100 is block 80; the canonical tables reach block 80 and slot 100, the head tables block 95 */
const SLOT = 100;
const BLOCK = 80;
const HEAD_SLOT = 110;
const HEAD_BLOCK = 90;

const boundsFixture: Bounds = {
  fct_slot_summary: { min: slotTime(0), max: slotTime(SLOT) },
  fct_slot_payload_outcome: { min: slotTime(0), max: slotTime(SLOT + 1) },
  fct_execution_block_head: { min: 1, max: 95 },
  fct_execution_transaction_head: { min: 1, max: 95 },
  int_block_gas_dimension: { min: 50, max: BLOCK },
  int_block_access_list_parallelism: { min: 50, max: BLOCK },
};

const gasSplit = {
  block_number: BLOCK,
  block_date_time: slotTime(SLOT) * 1_000_000,
  gas_limit: 200_000_000,
  gas_used: 90_000_000,
  execution_gas_used: 30_000_000,
  state_gas_used: 90_000_000,
  state_bytes: 58_823,
  split_complete: true,
};
const accessList = {
  block_number: BLOCK,
  block_date_time: slotTime(SLOT) * 1_000_000,
  account_count: 20,
  storage_read_count: 12,
  storage_slot_changed_count: 9,
  bal_items: 41,
  bal_item_limit: 100_000,
  bal_item_limit_used: 0.00041,
  transaction_count: 10,
  dependent_transaction_count: 7,
  cross_sender_dependent_transaction_count: 3,
  critical_path_share: 0.25,
};
const timing = {
  meta_execution_implementation: 'Reth',
  meta_execution_version: '2.12.1',
  node_class: '',
  status: 'VALID',
  observation_count: 1,
  avg_duration_ms: 29,
  median_duration_ms: 29,
  min_duration_ms: 29,
  max_duration_ms: 29,
};
const transaction = { transaction_hash: '0xaa', transaction_index: 0, gas_used: 21_000, success: true };

type Rows = Record<string, object[]>;

/** Answers each table from `rows`, filtered by the slot time or block number asked for where the row has one */
const tables = (rows: Rows, bounds = boundsFixture): ReturnType<typeof http.get>[] => [
  http.get('*/bounds', () => HttpResponse.json(bounds)),
  http.get('*/config', () => HttpResponse.json({ networks: [gloasNetwork], features: [] })),
  http.get('*/api/v1/:table', ({ params, request }) => {
    const table = String(params.table);
    const query = new URL(request.url).searchParams;
    const asked = ['block_number', 'block_date_time', 'slot_start_date_time'] as const;
    const matching = (rows[table] ?? []).filter(row =>
      asked.every(key => {
        const value = (row as Record<string, unknown>)[key];
        const wanted = query.get(`${key}_eq`);
        return wanted === null || value === undefined || String(value) === wanted;
      })
    );
    return HttpResponse.json({ [table]: matching });
  }),
];

const processed: Rows = {
  fct_slot_summary: [
    { slot_start_date_time: slotTime(SLOT), block_number: BLOCK, gas_used: 90_000_000, gas_limit: 200_000_000 },
  ],
  int_block_gas_dimension: [gasSplit],
  int_block_access_list_parallelism: [accessList],
  fct_engine_new_payload_by_slot: [timing],
  fct_engine_new_payload_by_el_client: [timing],
  fct_execution_transaction_head: [
    { ...transaction, block_number: BLOCK },
    { ...transaction, block_number: BLOCK, transaction_hash: '0xbb', transaction_index: 1, success: false },
  ],
};

interface HarnessProps {
  slot?: number;
  isGloas?: boolean;
  isOrphaned?: boolean;
  beaconBlock?: FctBlockHead;
}

/** The tab as the slot page wires it */
function Harness({ slot = SLOT, isGloas = true, isOrphaned = false, beaconBlock }: HarnessProps): JSX.Element {
  const execution = useSlotExecution({ slotTimestamp: slotTime(slot), isGloas, isOrphaned, beaconBlock });
  const timings = useSlotEngineTimings({ slot });
  return (
    <SlotExecution
      slot={slot}
      isGloas={isGloas}
      isMissedSlot={false}
      isOrphaned={isOrphaned}
      execution={execution}
      timings={timings}
      hasBlobs={false}
    />
  );
}

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{ currentNetwork: gloasNetwork, networks: [gloasNetwork], isLoading: false, setCurrentNetwork: vi.fn() }}
    >
      {children}
    </NetworkContext>
  );
}

const show = (props: HarnessProps = {}): ReturnType<typeof render> =>
  render(<Harness {...props} />, { wrapper, client: createQueryClient({ retry: false, retryDelay: 0 }) });

describe('SlotExecution', () => {
  it('shows what a processed block did, with the gas that filled it and who overlaps whom', async () => {
    server.use(...tables(processed));
    show();
    expect(await screen.findByText('Set by state gas, the larger of the two')).toBeInTheDocument();
    expect(screen.getByText('45% full')).toBeInTheDocument();
    expect(await screen.findByText('41 items in the access list')).toBeInTheDocument();
    expect(screen.getByText('At most 4× faster in parallel')).toBeInTheDocument();
    expect(screen.getByText('No overlap').closest('div')).toHaveTextContent('3');
    expect(screen.getByText("Overlap only their own sender's").closest('div')).toHaveTextContent('4');
    expect(screen.getByText("Overlap another sender's").closest('div')).toHaveTextContent('3');
    expect(await screen.findByText('2 transactions, 1 failed')).toBeInTheDocument();
  });

  it('times clients on general nodes when no reference node timed the slot, and says so', async () => {
    server.use(...tables(processed));
    const { unmount } = show();
    expect(await screen.findByText(/on general Xatu nodes rather than reference hardware/)).toBeInTheDocument();
    expect(screen.getByText('2.12.1')).toBeInTheDocument();
    unmount();

    const reference = { ...timing, node_class: 'eip7870-block-builder', meta_execution_version: '3.0.0' };
    server.use(
      ...tables({
        ...processed,
        fct_engine_new_payload_by_slot: [timing, reference],
        fct_engine_new_payload_by_el_client: [timing, reference],
      })
    );
    show();
    expect(await screen.findByText('3.0.0')).toBeInTheDocument();
    expect(screen.queryByText('2.12.1')).not.toBeInTheDocument();
    expect(screen.queryByText(/general Xatu nodes/)).not.toBeInTheDocument();
  });

  it('picks the nodes for each call on its own', async () => {
    const blobs = {
      ...timing,
      node_class: 'eip7870-block-builder',
      status: 'SUCCESS',
      meta_execution_version: '3.0.0',
    };
    server.use(
      ...tables({
        ...processed,
        fct_engine_get_blobs_by_slot: [blobs],
        fct_engine_get_blobs_by_el_client: [blobs],
      })
    );
    show();
    expect(await screen.findByText('Blob retrieval timing')).toBeInTheDocument();
    expect(screen.getByText('3.0.0')).toBeInTheDocument();
    expect(
      screen.getByText('Block validation timing, on general Xatu nodes rather than reference hardware')
    ).toBeInTheDocument();
    expect(screen.getByText('2.12.1')).toBeInTheDocument();
  });

  it('shows a new block from the head, and says the rest is still to come', async () => {
    server.use(
      ...tables({
        fct_execution_block_head: [
          {
            block_number: HEAD_BLOCK,
            block_date_time: slotTime(HEAD_SLOT),
            gas_used: 50_000_000,
            gas_limit: 200_000_000,
          },
        ],
        fct_execution_transaction_head: [{ ...transaction, block_number: HEAD_BLOCK }],
      })
    );
    show({ slot: HEAD_SLOT });
    expect(await screen.findByText('25% full')).toBeInTheDocument();
    expect(screen.getByText('Gas split and access list still to come')).toBeInTheDocument();
    expect(await screen.findByText('1 transaction, none failed')).toBeInTheDocument();
  });

  it('never shows an orphaned block the figures of the block that took its height', async () => {
    const taken = slotTime(SLOT + 1) * 1_000_000;
    server.use(
      ...tables({
        ...processed,
        int_block_gas_dimension: [{ ...gasSplit, block_date_time: taken }],
        int_block_access_list_parallelism: [{ ...accessList, block_date_time: taken }],
      })
    );
    show({ isOrphaned: true });
    expect(await screen.findByText('No gas split or access list')).toBeInTheDocument();
    expect(await screen.findByText('2 transactions, 1 failed')).toBeInTheDocument();
    expect(screen.queryByText(/items in the access list/)).not.toBeInTheDocument();
    expect(screen.queryByText('State gas')).not.toBeInTheDocument();
  });

  it('says there was nothing to execute when the block landed without its payload', async () => {
    server.use(
      ...tables({
        fct_slot_summary: [{ slot_start_date_time: slotTime(SLOT) }],
        fct_slot_payload_outcome: [
          { slot: SLOT, slot_start_date_time: slotTime(SLOT), payload_outcome: 'empty', updated_date_time: 1 },
        ],
      })
    );
    show();
    expect(await screen.findByText("This slot's block landed without its execution payload.")).toBeInTheDocument();
  });

  it('shows gas used alone before Gloas, with nothing about access lists', async () => {
    server.use(...tables({ fct_execution_transaction_head: [{ ...transaction, block_number: 60 }] }));
    show({
      slot: 10,
      isGloas: false,
      beaconBlock: {
        execution_payload_block_number: 60,
        execution_payload_gas_used: 15_000_000,
        execution_payload_gas_limit: 60_000_000,
      },
    });
    expect(await screen.findByText('25% full')).toBeInTheDocument();
    expect(await screen.findByText('1 transaction, none failed')).toBeInTheDocument();
    expect(screen.queryByText(/access list/i)).not.toBeInTheDocument();
    expect(screen.queryByText('State gas')).not.toBeInTheDocument();
  });

  it('says which read failed and keeps the others', async () => {
    server.use(
      http.get('*/int_block_access_list_parallelism', () => new HttpResponse(null, { status: 500 })),
      ...tables(processed)
    );
    show();
    expect(await screen.findByText('Could not load the access list', undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText('45% full')).toBeInTheDocument();
  });

  it('says when client timings fail, under the retries the app uses, and keeps the rest', async () => {
    server.use(
      http.get('*/fct_engine_*', () => new HttpResponse(null, { status: 500 })),
      ...tables(processed)
    );
    render(<Harness />, { wrapper, client: createQueryClient({ retryDelay: 0 }) });
    expect(await screen.findByText('Could not load client timings')).toBeInTheDocument();
    expect(await screen.findByText('45% full')).toBeInTheDocument();
  });

  it('holds the place of cards that are loading', async () => {
    server.use(
      http.get('*/int_block_access_list_parallelism', () => new Promise<never>(() => {})),
      ...tables(processed)
    );
    const { container } = show();
    await screen.findByText('45% full');
    await waitFor(() => expect(container.querySelectorAll('.animate-shimmer')).toHaveLength(2));
  });
});
