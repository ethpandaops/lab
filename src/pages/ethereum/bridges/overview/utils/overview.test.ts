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
      proofs: [],
      proofDays: [],
      withdrawals: [
        { day_start_date: '2026-12-15', chain: 'op_mainnet', p50_proof_to_finalization_seconds_30d: 1 },
        { day_start_date: '2026-12-16', chain: 'op_mainnet', p50_proof_to_finalization_seconds_30d: 604_800 },
      ],
      changes: [{ block_date_time: 1797259451, chain: 'op_mainnet', shared_with: ['unichain'] }],
      days: 30,
      nowSeconds: 1797400000,
    });
    expect(op).toMatchObject({ ethHeld: 190, ethHeldBefore: 190, medianToFinalize: 604_800, lastChange: 1797259451 });
    expect(uni).toMatchObject({ ethHeld: undefined, heldWith: 'op_mainnet', lastChange: 1797259451 });
    expect(base?.ethHeld).toBeUndefined();
  });
});
