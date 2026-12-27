import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import type { FctOpWithdrawal } from '@/api/types.gen';
import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';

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
});

describe('useSettledClaims', () => {
  it('shows a withdrawal by the claim that stands when only the latest one was rejected', async () => {
    const asked: URLSearchParams[] = [];
    server.use(
      http.get('*/int_op_withdrawal_proof', ({ request }) => {
        asked.push(new URL(request.url).searchParams);
        return HttpResponse.json({
          int_op_withdrawal_proof: [
            { withdrawal_hash: '0x1', proof_submitter: '0xa', block_number: 10, dispute_game_address: '0xopen' },
            { withdrawal_hash: '0x1', proof_submitter: '0xb', block_number: 20, dispute_game_address: '0xlost' },
            { withdrawal_hash: '0x2', proof_submitter: '0xa', block_number: 5, dispute_game_address: '0xlost' },
            { withdrawal_hash: '0x2', proof_submitter: '0xb', block_number: 7, dispute_game_address: '0xlost' },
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
    expect(asked[1]?.get('game_address_in_values')?.split(',').sort()).toEqual(['0xlost', '0xopen']);
  });
});
