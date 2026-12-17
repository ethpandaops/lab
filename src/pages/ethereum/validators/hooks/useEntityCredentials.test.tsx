import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';

import { useEntityCredentials } from './useEntityCredentials';

const network: Network = {
  name: 'mainnet',
  display_name: 'Mainnet',
  chain_id: 1,
  genesis_time: 1606824000,
  genesis_delay: 0,
  forks: { consensus: {} },
};

const GWEI = 1e9;
const row = (day: string, entity: string, credential: string, validators: number, eth: number): object => ({
  day_start_date: day,
  organisation: entity,
  credential_type: credential,
  active_validator_count: validators,
  active_effective_balance: eth * GWEI,
  active_balance: eth * GWEI,
});

const ROWS = [
  row('2026-08-27', 'kiln_lido', '0x01', 100, 3_200),
  row('2026-08-27', 'figment', '0x01', 50, 1_600),
  row('2026-09-25', 'kiln_lido', '0x01', 60, 1_920),
  row('2026-09-25', 'lido', '0x02', 2, 4_000),
  row('2026-09-25', 'figment', '0x01', 40, 1_280),
  row('2026-09-25', 'figment', '0x02', 1, 320),
  row('2026-09-25', 'newcomer', '0x02', 1, 64),
];

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{ currentNetwork: network, setCurrentNetwork: vi.fn(), networks: [network], isLoading: false }}
    >
      {children}
    </NetworkContext>
  );
}

describe('useEntityCredentials', () => {
  it("sums each entity's credential types and compares its compounding share with the first day", async () => {
    server.use(
      http.get('*/fct_validator_stake_by_entity_daily', () =>
        HttpResponse.json({ fct_validator_stake_by_entity_daily: ROWS })
      )
    );

    const { result } = renderHook(() => useEntityCredentials('2026-08-27', '2026-09-25'), { wrapper });
    await waitFor(() => expect(result.current.entities).toHaveLength(4));

    const [lido, kiln, figment, newcomer] = result.current.entities;
    expect(lido?.entity).toBe('lido');
    expect(lido?.start).toBeNull();
    expect(kiln?.entity).toBe('kiln_lido');
    expect(kiln?.byType['0x01']).toEqual({ count: 60, stakeEth: 1_920 });
    expect(kiln?.start).toEqual({ stakeEth: 3_200, compoundingEth: 0 });
    expect(figment?.stakeEth).toBe(1_600);
    expect(figment?.validators).toBe(41);
    expect(figment?.start).toEqual({ stakeEth: 1_600, compoundingEth: 0 });
    expect(newcomer?.start).toBeNull();
  });
});
