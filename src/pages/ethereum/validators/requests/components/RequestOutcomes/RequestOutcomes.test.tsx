import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { bucketOutcomes, type OutcomeCount } from '@/pages/ethereum/validators/utils/execution-requests';
import { fireEvent, render, screen } from '@/test-utils';

import { RequestOutcomes } from './RequestOutcomes';

const HOUR = 3600;
const NOW = Math.floor(Date.UTC(2026, 11, 31, 20, 30) / 1000);
/** 21 whole hours and the one in progress, in which the data ends */
const STARTS = Array.from({ length: 22 }, (_, i) => NOW - 24.5 * HOUR + i * HOUR);

const show = (counts: OutcomeCount[]): void => {
  render(
    <RequestOutcomes
      buckets={bucketOutcomes(counts, 'hour', STARTS)}
      decidedUntil={STARTS.at(-1)! + 600}
      from={NOW - 24 * HOUR}
      to={NOW}
      now={NOW}
    />
  );
};

const rejected = (request_type: string, rejection_reason: string, request_count: number): OutcomeCount => ({
  start: STARTS[10]!,
  request_type,
  status: 'rejected',
  rejection_reason,
  request_count,
});

describe('RequestOutcomes', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('says how many of each type took effect, failed or were junk, and why the failed ones did', () => {
    show([
      { start: STARTS[3]!, request_type: 'exit_request', status: 'applied', request_count: 4 },
      rejected('exit_request', 'unknown_validator', 2000),
      rejected('exit_request', 'not_active', 2),
      rejected('exit_request', 'source_address_mismatch', 369),
      rejected('switch_to_compounding', 'unknown_validator', 1780),
    ]);
    const headingRow = (name: string): string | null | undefined =>
      screen.getByRole('heading', { name }).nextElementSibling?.textContent;
    expect(headingRow('Exits')).toBe('4 took effect371 failed2,000 junk');
    expect(headingRow('Consolidations')).toBe('0 took effect1,780 junk');
    expect(headingRow('Switches to 0x02')).toBe('0 took effect');

    const failed = screen.getByRole('button', { name: '371 failed' });
    expect(failed).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(failed);
    const reasons = document.getElementById(failed.getAttribute('aria-controls')!)!;
    expect([...reasons.children].map(reason => reason.textContent)).toEqual([
      "Sender isn't the withdrawal address369",
      'Validator not active2',
    ]);
  });

  it('draws junk of a small type too, and no junk lane for the ones without any', () => {
    show([rejected('withdrawal_request', 'unknown_validator', 500)]);
    expect(screen.getAllByText('Junk, own scale')).toHaveLength(1);
    expect(
      screen.getByRole('heading', { name: 'Partial withdrawals' }).closest('div')?.parentElement
    ).toHaveTextContent('Junk, own scale500');
  });

  it('reads out each hour, and calls hours past the data undecided instead of empty', () => {
    show([{ start: STARTS[3]!, request_type: 'exit_request', status: 'applied', request_count: 4 }]);
    const exits = screen.getByRole('slider', { name: 'Exits over time' });

    fireEvent.keyDown(exits, { key: 'End' });
    expect(exits).toHaveAttribute('aria-valuetext', expect.stringMatching(/: not decided yet$/));
    for (let i = 0; i < 3; i++) fireEvent.keyDown(exits, { key: 'ArrowLeft' });
    expect(exits).toHaveAttribute('aria-valuetext', expect.stringMatching(/, so far: 0 took effect$/));
    fireEvent.keyDown(exits, { key: 'ArrowLeft' });
    expect(exits).toHaveAttribute('aria-valuetext', expect.stringMatching(/\d: 0 took effect$/));
  });
});
