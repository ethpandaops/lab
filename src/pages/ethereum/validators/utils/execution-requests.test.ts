import { describe, expect, it } from 'vitest';

import { groupRejectedSenders, summarizeOutcomes } from './execution-requests';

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
        // Outside the range, a deposit, and a zeroed row: all ignored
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
        { day: '2026-12-09', applied: 5, rejected: { not_active: 1 } },
        { day: '2026-12-10', applied: 0, rejected: { source_address_mismatch: 369 } },
      ],
    });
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
        sourceAddress: '0xaa',
        requestType: 'exit_request',
        rejectionReason: 'source_address_mismatch',
        requests: 3,
        validators: 2,
      },
      {
        sourceAddress: '0xbb',
        requestType: 'consolidation',
        rejectionReason: 'target_not_compounding',
        requests: 1,
        validators: 1,
      },
    ]);
  });

  it('keeps the newest version of a request read twice', () => {
    const request = {
      ...base,
      position_in_block: 0,
      request_type: 'withdrawal_request',
      source_address: '0xaa',
      validator_pubkey: '0x1',
    };
    const groups = groupRejectedSenders([
      { ...request, version: 2 },
      { ...request, version: 1, status: 'unknown', rejection_reason: '' },
    ]);
    expect(groups.map(g => g.requests)).toEqual([1]);

    const superseded = groupRejectedSenders([
      { ...request, version: 1 },
      { ...request, version: 2, status: 'applied', rejection_reason: '' },
    ]);
    expect(superseded).toEqual([]);
  });
});
