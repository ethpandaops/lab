import { describe, expect, it } from 'vitest';

import type { FctTransactionOutOfGasByAddressDaily } from '@/api/types.gen';
import { spanDays } from '@/utils/glamsterdam';

import { failingRecipients, forkWeek, recordedSpan } from './failing-recipients';

const activation = { epoch: 143616, timestamp: 1797361944, day: '2026-12-15' };

const row = (day: string, to_address: string, outOfGas: number): FctTransactionOutOfGasByAddressDaily => ({
  day_start_date: day,
  to_address,
  transaction_count: 400,
  failed_count: outOfGas,
  out_of_gas_count: outOfGas,
});

const A = '0x0820f975ce90ee5c508657f0c58b71d1fcc85ce0';
const B = '0x956962c34687a954e611a83619abaa37ce6bc78a';

describe('forkWeek', () => {
  it('covers a week each side of the fork day, cut short at yesterday', () => {
    expect(forkWeek(activation, '2026-12-18')).toEqual({ from: '2026-12-08', to: '2026-12-18' });
    expect(forkWeek(activation, '2027-02-01')).toEqual({ from: '2026-12-08', to: '2026-12-22' });
  });
});

describe('recordedSpan', () => {
  it('covers the days with rows, and needs one on each side of the fork day', () => {
    const rows = ['2026-12-17', '2026-12-10', '2026-12-15'].map(day => row(day, A, 1));
    expect(recordedSpan(rows, activation.day)).toEqual({ from: '2026-12-10', to: '2026-12-17' });
    expect(recordedSpan(rows.slice(1), activation.day)).toBeNull();
    expect(recordedSpan([row('2026-12-17', A, 1)], activation.day)).toBeNull();
  });
});

describe('failingRecipients', () => {
  it('compares daily averages, so a recipient failing at a steady rate adds nothing however short the after side', () => {
    const span = forkWeek(activation, '2026-12-17');
    const steady = spanDays(span).map(day => row(day, A, 100));
    // The fork day's own failures count on neither side
    const rising = spanDays(span).map(day =>
      row(day, B, day > '2026-12-15' ? 300 : day === '2026-12-15' ? 9_000 : 100)
    );
    expect(
      failingRecipients([...steady, ...rising], span, activation.day).map(r => [
        r.address,
        r.outOfGasPerDayBefore,
        r.outOfGasPerDayAfter,
        r.addedPerDay,
      ])
    ).toEqual([
      [B, 100, 300, 200],
      [A, 100, 100, 0],
    ]);
  });
});
