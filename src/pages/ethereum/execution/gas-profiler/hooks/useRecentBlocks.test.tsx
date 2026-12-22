import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import type { IntBlockCanonical, IntBlockOpcodeGas, IntTransactionCallFrame } from '@/api/types.gen';
import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';

import { useRecentBlocks } from './useRecentBlocks';

const network: Network = {
  name: 'hoodi',
  display_name: 'Hoodi',
  chain_id: 560048,
  genesis_time: 1742213400,
  genesis_delay: 0,
  forks: { consensus: {} },
};

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{ currentNetwork: network, setCurrentNetwork: vi.fn(), networks: [network], isLoading: false }}
    >
      {children}
    </NetworkContext>
  );
}

const header = (block: number, gasUsed: number): IntBlockCanonical => ({
  execution_payload_block_number: block,
  execution_payload_gas_used: gasUsed,
  execution_payload_gas_limit: 200_000_000,
});

const serveBlocks = (
  headers: IntBlockCanonical[],
  opcodes: IntBlockOpcodeGas[],
  frames: IntTransactionCallFrame[]
): void =>
  server.use(
    http.get('*/bounds', () =>
      HttpResponse.json(
        Object.fromEntries(
          ['int_block_opcode_gas', 'int_transaction_call_frame', 'int_transaction_call_frame_opcode_gas'].map(table => [
            table,
            { min: '1', max: '104' },
          ])
        )
      )
    ),
    http.get('*/int_block_canonical', () => HttpResponse.json({ int_block_canonical: headers })),
    http.get('*/int_block_opcode_gas', () => HttpResponse.json({ int_block_opcode_gas: opcodes })),
    http.get('*/int_transaction_call_frame', ({ request }) => {
      const asked = new URL(request.url).searchParams.get('block_number_in_values')?.split(',') ?? [];
      return HttpResponse.json({
        int_transaction_call_frame: frames.filter(f => asked.includes(String(f.block_number))),
      });
    })
  );

describe('useRecentBlocks', () => {
  it('keeps blocks without opcode rows, as zero opcodes when traced and unknown when not', async () => {
    const transfer = { call_frame_id: 0, opcode_count: 0, receipt_gas_used: 21_000, intrinsic_gas: 21_000 };
    serveBlocks(
      [header(100, 100_000_000), header(101, 42_000), header(102, 0), header(103, 2_500_000), header(104, 42_000)],
      [
        { block_number: 100, opcode: 'ADD', count: 40 },
        { block_number: 100, opcode: 'MUL', count: 2 },
      ],
      [
        { ...transfer, block_number: 101, transaction_hash: '0xa', gas_refund: 0 },
        { ...transfer, block_number: 101, transaction_hash: '0xb', gas_refund: 0 },
        { ...transfer, block_number: 103, transaction_hash: '0xc', gas_refund: null },
        { ...transfer, block_number: 104, transaction_hash: '0xd', gas_refund: 0 },
        { ...transfer, block_number: 104, transaction_hash: '0xe', gas_refund: null },
      ]
    );
    const { result } = renderHook(() => useRecentBlocks({ count: 5 }), { wrapper });
    await waitFor(() => expect(result.current.blocks).not.toHaveLength(0));
    expect(result.current.blocks.map(b => [b.blockNumber, b.opcodeCount])).toEqual([
      [100, 42],
      [101, 0],
      [102, 0],
      [103, null],
      [104, null],
    ]);
  });
});
