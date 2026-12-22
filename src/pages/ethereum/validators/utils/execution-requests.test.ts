import { describe, expect, it } from 'vitest';

import { coveredDays, groupRejectedSenders, summarizeOutcomes } from './execution-requests';

describe('summarizeOutcomes', () => {
  const days = ['2026-12-09', '2026-12-10'];

  it('counts every decided request as sent, and splits rejections by reason and day', () => {
    const summary = summarizeOutcomes(
      [
        { day_start_date: '2026-12-09', request_type: 'exit_request', status: 'applied', request_count: 5 },
        {
          day_start_date: '2026-12-09',
          request_type: 'exit_request',
          status: 'rejected',
          rejection_reason: 'not_active',
          request_count: 1,
        },
        {
          day_start_date: '2026-12-10',
          request_type: 'exit_request',
          status: 'rejected',
          rejection_reason: 'source_address_mismatch',
          request_count: 369,
        },
        { day_start_date: '2026-12-10', request_type: 'exit_request', status: 'unknown', request_count: 2 },
        // Outside the range and a zeroed row: both ignored
        { day_start_date: '2026-12-08', request_type: 'exit_request', status: 'applied', request_count: 40 },
        { day_start_date: '2026-12-10', request_type: 'deposit', status: 'applied', request_count: 7 },
        { day_start_date: '2026-12-10', request_type: 'consolidation', status: 'applied', request_count: 0 },
      ],
      days
    );

    expect(summary.exit_request).toEqual({
      sent: 377,
      applied: 5,
      unknown: 2,
      reasons: ['source_address_mismatch', 'not_active'],
      byDay: [
        { day: '2026-12-09', applied: 5, unknown: 0, rejected: { not_active: 1 } },
        { day: '2026-12-10', applied: 0, unknown: 2, rejected: { source_address_mismatch: 369 } },
      ],
    });
    expect(summary.deposit).toMatchObject({ sent: 7, applied: 7 });
    expect(summary.consolidation.sent).toBe(0);
    expect(summary.consolidation.byDay).toHaveLength(2);
  });
});

describe('groupRejectedSenders', () => {
  const base = { slot_start_date_time: 1765324800, status: 'rejected', rejection_reason: 'source_address_mismatch' };

  it('counts requests per sender, type and reason, and validators once each', () => {
    const groups = groupRejectedSenders([
      { ...base, position_in_block: 0, request_type: 'exit_request', source_address: '0xaa', validator_pubkey: '0x1' },
      { ...base, position_in_block: 1, request_type: 'exit_request', source_address: '0xaa', validator_pubkey: '0x1' },
      { ...base, position_in_block: 2, request_type: 'exit_request', source_address: '0xaa', validator_pubkey: '0x2' },
      {
        ...base,
        position_in_block: 0,
        request_type: 'consolidation',
        rejection_reason: 'target_not_compounding',
        source_address: '0xbb',
        validator_pubkey: '0x3',
      },
    ]);

    expect(groups).toEqual([
      {
        sender: '0xaa',
        requestType: 'exit_request',
        rejectionReason: 'source_address_mismatch',
        requests: 3,
        validators: 2,
      },
      {
        sender: '0xbb',
        requestType: 'consolidation',
        rejectionReason: 'target_not_compounding',
        requests: 1,
        validators: 1,
      },
    ]);
  });

  it('groups deposits, which name no sender, by their withdrawal credentials', () => {
    const deposit = { ...base, request_type: 'deposit', rejection_reason: 'invalid_deposit', source_address: null };
    const groups = groupRejectedSenders([
      { ...deposit, position_in_block: 0, withdrawal_credentials: '0x01aa', validator_pubkey: '0x1' },
      { ...deposit, position_in_block: 1, withdrawal_credentials: '0x01aa', validator_pubkey: '0x2' },
      { ...deposit, position_in_block: 2, withdrawal_credentials: '0x00bb', validator_pubkey: '0x3' },
    ]);
    expect(groups.map(g => [g.sender, g.requests, g.validators])).toEqual([
      ['0x01aa', 2, 2],
      ['0x00bb', 1, 1],
    ]);
  });

  it('counts a request read twice once', () => {
    const request = {
      ...base,
      position_in_block: 0,
      request_type: 'withdrawal_request',
      source_address: '0xaa',
      validator_pubkey: '0x1',
    };
    expect(groupRejectedSenders([request, { ...request }]).map(g => g.requests)).toEqual([1]);
  });
});

describe('coveredDays', () => {
  const at = (iso: string): number => Date.parse(iso) / 1000;
  // 00:30 UTC on Dec 17: Dec 16 is the last complete day
  const now = Date.parse('2026-12-17T00:30:00Z');

  it('ends at the last complete day the table has processed in full', () => {
    const days = coveredDays(3, { min: at('2026-01-01T00:00:00Z'), max: at('2026-12-16T22:00:00Z') }, now);
    expect(days).toEqual(['2026-12-14', '2026-12-15']);
  });

  it('starts at the first day the table covers in full', () => {
    const days = coveredDays(null, { min: at('2026-12-13T08:00:00Z'), max: at('2026-12-17T00:00:00Z') }, now);
    expect(days).toEqual(['2026-12-14', '2026-12-15', '2026-12-16']);
  });

  it('is empty before the table has a complete day', () => {
    expect(coveredDays(14, { min: at('2026-12-17T00:05:00Z'), max: at('2026-12-17T00:25:00Z') }, now)).toEqual([]);
  });
});
