import { describe, expect, it } from 'vitest';

import type { FctTransactionOutOfGasByAddressDaily } from '@/api/types.gen';
import { failingRecipients, failureDays, ratePercent } from './repricing';

const row = (
  day: string,
  to_address: string,
  failed: number,
  outOfGas: number,
  failed21k = 0
): FctTransactionOutOfGasByAddressDaily => ({
  day_start_date: day,
  to_address,
  transaction_count: failed * 4,
  failed_count: failed,
  out_of_gas_count: outOfGas,
  gas_limit_21000_failed_count: failed21k,
});

const A = '0x0820f975ce90ee5c508657f0c58b71d1fcc85ce0';
const B = '0x956962c34687a954e611a83619abaa37ce6bc78a';
const rows = [
  row('2026-10-05', B, 300, 300),
  row('2026-10-05', A, 200, 0),
  row('2026-10-06', A, 6000, 6000),
  row('2026-10-07', A, 15000, 14000),
  row('2026-10-07', B, 350, 320),
  row('2026-10-07', '', 10, 5, 4),
];

describe('failureDays', () => {
  it('sums every recipient into each day and keeps days without rows at zero', () => {
    const days = failureDays(
      rows,
      [
        { day_start_date: '2026-10-05', total_transactions: 50_000 },
        { day_start_date: '2026-10-07', total_transactions: 100_000 },
      ],
      ['2026-10-05', '2026-10-07', '2026-10-08']
    );
    expect(days).toEqual([
      { day: '2026-10-05', transactions: 50_000, failed: 500, outOfGas: 300, failed21k: 0 },
      { day: '2026-10-07', transactions: 100_000, failed: 15_360, outOfGas: 14_325, failed21k: 4 },
      { day: '2026-10-08', transactions: null, failed: 0, outOfGas: 0, failed21k: 0 },
    ]);
    expect(ratePercent(15_360, 100_000)).toBe(15.36);
    expect(ratePercent(5, null)).toBeNull();
  });
});

describe('failingRecipients', () => {
  it('ranks by out-of-gas failures added after the fork, leaving the fork day out of both sides', () => {
    const recipients = failingRecipients(rows, '2026-10-06');
    expect(recipients.map(r => [r.address, r.outOfGasBefore, r.outOfGasAfter, r.added])).toEqual([
      [A, 0, 14_000, 14_000],
      [B, 300, 320, 20],
      ['', 0, 5, 5],
    ]);
    expect(recipients[0]?.outOfGas).toBe(20_000);
  });

  it('ranks by out-of-gas failures without a fork in range', () => {
    expect(failingRecipients(rows, null).map(r => r.address)).toEqual([A, B, '']);
  });
});
