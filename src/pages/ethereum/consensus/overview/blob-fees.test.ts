import { describe, expect, it } from 'vitest';
import { blobSenders, costPerBlob, median, spreadDays } from './blob-fees';

const GWEI = 1e9;

describe('costPerBlob', () => {
  it('divides all fees by all blobs, so a quiet day weighs less than a busy one', () => {
    expect(
      costPerBlob([
        { blob_count: 1, blob_fee: String(100 * GWEI), execution_fee: String(900 * GWEI) },
        { blob_count: 9, blob_fee: String(100 * GWEI), execution_fee: String(100 * GWEI) },
      ])
    ).toEqual({ blobFee: 20, executionFee: 100 });
  });

  it('has no cost without blobs', () => {
    expect(costPerBlob([{ blob_count: 0, blob_fee: '0', execution_fee: '0' }])).toBeUndefined();
  });
});

describe('spreadDays', () => {
  it('spreads a long range over its whole length', () => {
    const days = Array.from({ length: 100 }, (_, i) => String(i));
    expect(spreadDays(days, 4)).toEqual(['0', '33', '66', '99']);
    expect(spreadDays(days.slice(0, 4), 4)).toEqual(['0', '1', '2', '3']);
  });
});

describe('median', () => {
  it('takes the middle day, or the mean of the middle two', () => {
    expect(median([9, 1, 100])).toBe(9);
    expect(median([4, 1, 100, 2])).toBe(3);
    expect(median([])).toBeUndefined();
  });
});

describe('blobSenders', () => {
  const row = (submitter_address: string, blob_count: number): Parameters<typeof blobSenders>[0][number] => ({
    submitter_address,
    blob_count,
  });

  it('ranks senders by blobs over all days and keeps the rest in one row', () => {
    const rows = [row('0xa', 6), row('0xb', 5), row('0xb', 5), row('0xc', 3), row('0xd', 1)];
    expect(blobSenders(rows, 2)).toEqual([
      { address: '0xb', blobs: 10 },
      { address: '0xa', blobs: 6 },
      { address: null, blobs: 4 },
    ]);
  });
});
