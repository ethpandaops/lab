import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import type { FctOpWithdrawal, IntOpWithdrawalProof } from '@/api/types.gen';
import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';
import { createQueryClient } from '@/utils/query-client';

import { useSettledClaims } from './useSettledClaims';

const network: Network = {
  name: 'mainnet',
  display_name: 'Mainnet',
  chain_id: 1,
  genesis_time: 1606824023,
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

const claim = (hash: string, submitters: string[], first: number, last: number): FctOpWithdrawal => ({
  withdrawal_hash: hash,
  proof_submitters: submitters,
  first_proven_block_number: first,
  last_proven_block_number: last,
  finalized: false,
  latest_proof_dispute_game_status: 'challenger_wins',
  last_proof_transaction_hash: `${hash}-${last}`,
});

const proof = (hash: string, submitter: string, block: number, game: string): IntOpWithdrawalProof => ({
  withdrawal_hash: hash,
  proof_submitter: submitter,
  block_number: block,
  dispute_game_address: game,
  transaction_hash: `${hash}-${block}`,
  portal: '0xop',
});

describe('useSettledClaims', () => {
  it('shows a withdrawal by the claim that stands when only the latest one was rejected', async () => {
    const asked: URLSearchParams[] = [];
    server.use(
      http.get('*/int_op_withdrawal_proof', ({ request }) => {
        asked.push(new URL(request.url).searchParams);
        return HttpResponse.json({
          int_op_withdrawal_proof: [
            proof('0x1', '0xa', 10, '0xopen'),
            proof('0x1', '0xb', 20, '0xlost'),
            proof('0x2', '0xa', 5, '0xlost'),
            proof('0x2', '0xb', 7, '0xlost'),
          ],
        });
      }),
      http.get('*/fct_op_dispute_game', ({ request }) => {
        asked.push(new URL(request.url).searchParams);
        return HttpResponse.json({
          fct_op_dispute_game: [
            { game_address: '0xopen', status: 'in_progress' },
            { game_address: '0xlost', status: 'challenger_wins' },
          ],
        });
      })
    );
    const rows = [
      claim('0x1', ['0xa', '0xb'], 10, 20),
      claim('0x2', ['0xa', '0xb'], 5, 7),
      claim('0x3', ['0xa'], 1, 99),
    ];
    const { result } = renderHook(() => useSettledClaims(rows, true), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.rows.map(row => row.latest_proof_dispute_game_status)).toEqual([
      'in_progress',
      'challenger_wins',
      'challenger_wins',
    ]);
    expect(asked[0]?.get('withdrawal_hash_in_values')).toBe('0x1,0x2');
    expect([asked[0]?.get('block_number_gte'), asked[0]?.get('block_number_lte')]).toEqual(['5', '20']);
    expect(asked[1]?.get('factory_ne')).toBe('');
    expect(asked[1]?.get('game_address_in_values')?.split(',').sort()).toEqual(['0xlost', '0xopen']);
  });

  it('reports a failed read instead of leaving a claim shown as rejected', async () => {
    server.use(http.get('*/int_op_withdrawal_proof', () => HttpResponse.json({ message: 'down' }, { status: 500 })));
    const { result } = renderHook(() => useSettledClaims([claim('0x1', ['0xa', '0xb'], 10, 20)], true), {
      client: createQueryClient({ retryDelay: 0 }),
      wrapper,
    });
    await waitFor(() => expect(result.current.error).not.toBeNull());
  });
});
