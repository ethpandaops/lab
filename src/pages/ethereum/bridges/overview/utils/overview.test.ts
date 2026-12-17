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
      finalization: [{ chain: 'op_mainnet', finalized: 3, median: 604_800, p90: 700_000 }],
      start: 0,
      now: 1,
    });
    expect(op).toMatchObject({ ethHeld: 190, ethHeldBefore: 190, medianToFinalize: 604_800 });
    expect(uni).toMatchObject({ ethHeld: undefined, heldWith: 'op_mainnet', medianToFinalize: undefined });
    expect(base?.ethHeld).toBeUndefined();
  });
});
