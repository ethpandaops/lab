import { describe, expect, it } from 'vitest';

import type { FctBridgeEscrowBalanceDaily } from '@/api/types.gen';

import { chainSummaries } from './overview';

const ETH = 10n ** 18n;
const escrow = (day: string, chain: string, eth: bigint, shared: string[] = []): FctBridgeEscrowBalanceDaily => ({
  day_start_date: day,
  chain,
  address: `0x${chain}`,
  token_address: '',
  balance: String(eth * ETH),
  is_custody: true,
  shared_with: shared,
});

describe('chainSummaries', () => {
  it('compares the latest day with 30 days earlier, adding the chains a shared contract took in, and names the custodian of a shared chain', () => {
    const [op, uni, base] = chainSummaries({
      chains: ['op_mainnet', 'unichain', 'base'],
      escrow: [
        escrow('2026-11-16', 'op_mainnet', 170n),
        escrow('2026-11-16', 'unichain', 20n),
        escrow('2026-11-17', 'op_mainnet', 999n),
        escrow('2026-12-16', 'op_mainnet', 190n, ['unichain']),
        escrow('2026-12-15', 'base', 900n),
      ],
      days: 30,
      claims: [],
      batches: [],
      finalization: [{ chain: 'op_mainnet', finalized: 3, median: 604_800, p90: 700_000 }],
      changes: [],
    });
    expect(op).toMatchObject({ ethHeld: 190, ethHeldBefore: 190, holdsFor: ['unichain'], medianToFinalize: 604_800 });
    expect(uni).toMatchObject({ ethHeld: undefined, heldWith: 'op_mainnet', medianToFinalize: undefined });
    expect(base?.ethHeld).toBeUndefined();
  });

  it('gives Lighter the cadence of its batches, and each chain its latest change, counting a shared contract’s', () => {
    const [unichain, lighter] = chainSummaries({
      chains: ['unichain', 'lighter'],
      escrow: [],
      days: 30,
      claims: [],
      batches: [
        {
          chain: 'lighter',
          sharedWith: [],
          kind: 'lighter_batch',
          created: 10,
          contested: 0,
          resolvedFor: 0,
          resolvedAgainst: 0,
          averageGap: 600,
          longestGap: 900,
        },
      ],
      finalization: [],
      changes: [
        {
          transaction_hash: '0x1',
          change_type: 'upgrade',
          chain: 'op_mainnet',
          shared_with: ['unichain'],
          block_date_time: 300,
        },
        { transaction_hash: '0x2', change_type: 'pause', chain: 'unichain', shared_with: [], block_date_time: 200 },
        { transaction_hash: '0x3', change_type: 'upgrade', chain: 'base', shared_with: [], block_date_time: 400 },
      ],
    });
    expect(unichain).toMatchObject({ cadence: [], lastChange: { time: 300, group: 'upgrades' } });
    expect(lighter).toMatchObject({
      cadence: [{ kind: 'lighter_batch', averageGap: 600, longestGap: 900 }],
      lastChange: undefined,
    });
  });
});
