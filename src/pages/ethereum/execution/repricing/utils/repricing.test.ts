import { describe, expect, it } from 'vitest';

import type { FctTransactionOutOfGasByAddressDaily } from '@/api/types.gen';
import { spanDays } from '@/utils/glamsterdam';
import { failingRecipients, failureRates, forkSides, recipientsWindowFor } from './repricing';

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
  });
});

describe('recipientsWindowFor', () => {
  it("follows the chart's range, capped at the table's longest window", () => {
    expect(recipientsWindowFor('fork')).toBe('fork');
    expect(recipientsWindowFor('7d')).toBe('7d');
    expect((['30d', '90d', '1y', 'all'] as const).map(recipientsWindowFor)).toEqual(['30d', '30d', '30d', '30d']);
  });
});

describe('forkSides', () => {
  it('counts the days on each side of the fork day and leaves it out', () => {
    expect(forkSides({ from: '2026-10-01', to: '2026-10-08' }, '2026-10-06')).toEqual({
      day: '2026-10-06',
      before: 5,
      after: 2,
    });
  });

  it('is null when the fork is outside the window or one side has no day', () => {
    expect(forkSides({ from: '2026-10-07', to: '2026-10-13' }, '2026-10-06')).toBeNull();
    expect(forkSides({ from: '2026-09-29', to: '2026-10-06' }, '2026-10-06')).toBeNull();
  });
});

describe('failingRecipients', () => {
  it('compares daily averages, so a recipient failing at a steady rate adds nothing however short the after side', () => {
    // 27 days before the fork and 2 after, as a 30d window two days after Hoodi's fork
    const span = { from: '2026-11-18', to: '2026-12-17' };
    const steady = spanDays(span).map(day => row(day, A, 100, 100));
    const rising = spanDays(span).map(day => row(day, B, 100, day > '2026-12-15' ? 300 : 100));
    const sides = forkSides(span, '2026-12-15');
    expect(sides).toEqual({ day: '2026-12-15', before: 27, after: 2 });
    const recipients = failingRecipients([...steady, ...rising], sides);
    expect(recipients.map(r => [r.address, r.outOfGasPerDayBefore, r.outOfGasPerDayAfter, r.addedPerDay])).toEqual([
      [B, 100, 300, 200],
      [A, 100, 100, 0],
    ]);
  });

  it('ranks by out-of-gas failures without the fork in the window', () => {
    const recipients = failingRecipients(rows, null);
    expect(recipients.map(r => r.address)).toEqual([A, B, '']);
    expect(recipients[0]?.addedPerDay).toBeNull();
  });
});
