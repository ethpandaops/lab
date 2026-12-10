import { describe, expect, it } from 'vitest';

import type { FctTransactionOutOfGasByAddressDaily } from '@/api/types.gen';
import { failingRecipients, failureRates, ratePercent } from './repricing';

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

describe('failureRates', () => {
  it("reads each day's rates from its counts, the 21,000-gas rate over 21,000-gas transactions only", () => {
    const rates = failureRates(
      [
        {
          day_start_date: '2026-10-07',
          transaction_count: 100_000,
          failed_count: 9_900,
          out_of_gas_count: 6_200,
          gas_limit_21000_count: 2_000,
          gas_limit_21000_failed_count: 114,
        },
        { day_start_date: '2026-10-08', transaction_count: 0, failed_count: 0, out_of_gas_count: 0 },
      ],
      ['2026-10-06', '2026-10-07', '2026-10-08']
    );
    expect(rates).toEqual([
      { failed: null, outOfGas: null, failed21k: null },
      { failed: 9.9, outOfGas: 6.2, failed21k: 5.7 },
      { failed: null, outOfGas: null, failed21k: null },
    ]);
    expect(ratePercent(15_360, 100_000)).toBe(15.36);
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
