import { describe, expect, it } from 'vitest';

import {
  bucketOutcomes,
  coveredStarts,
  groupRejectedSenders,
  sumOutcomes,
  type OutcomeCount,
} from './execution-requests';

describe('bucketOutcomes', () => {
  const [before, first, second] = ['2026-12-08', '2026-12-09', '2026-12-10'].map(day => Date.parse(day) / 1000) as [
    number,
    number,
    number,
  ];

  const row = (
    start: number,
    request_type: string,
    status: string,
    request_count: number,
    rejection_reason = ''
  ): OutcomeCount => ({
    start,
    request_type,
    status,
    request_count,
    rejection_reason,
  });

  it('splits each day into applied, failed with the reasons, junk and unknown', () => {
    const { exit_request, deposit } = bucketOutcomes(
      [
        row(first, 'exit_request', 'applied', 5),
        row(first, 'exit_request', 'rejected', 1, 'not_active'),
        row(second, 'exit_request', 'rejected', 369, 'source_address_mismatch'),
        row(second, 'exit_request', 'rejected', 11, 'not_active'),
        row(second, 'exit_request', 'rejected', 2000, 'unknown_validator'),
        row(second, 'exit_request', 'unknown', 2),
        row(before, 'exit_request', 'applied', 40),
        row(second, 'deposit', 'applied', 7),
      ],
      'day',
      [first, second]
    );

    expect(exit_request).toEqual([
      { from: first, to: second, applied: 5, failed: 1, junk: 0, unknown: 0, reasons: { not_active: 1 } },
      {
        from: second,
        to: second + 86_400,
        applied: 0,
        failed: 380,
        junk: 2000,
        unknown: 2,
        reasons: { source_address_mismatch: 369, not_active: 11 },
      },
    ]);
    expect(sumOutcomes(exit_request)).toEqual({
      applied: 5,
      failed: 381,
      junk: 2000,
      unknown: 2,
      reasons: { not_active: 12, source_address_mismatch: 369 },
    });
    expect(deposit.map(bucket => bucket.applied)).toEqual([0, 7]);
  });

  it('counts a switch that names no validator as a junk consolidation, and other failed switches as switches', () => {
    const { consolidation, switch_to_compounding } = bucketOutcomes(
      [
        row(first, 'switch_to_compounding', 'rejected', 1780, 'unknown_validator'),
        row(first, 'switch_to_compounding', 'rejected', 4, 'already_compounding'),
        row(first, 'consolidation', 'rejected', 2, 'unknown_validator'),
      ],
      'day',
      [first]
    );
    expect(consolidation[0]).toMatchObject({ junk: 1782, failed: 0 });
    expect(switch_to_compounding[0]).toMatchObject({ junk: 0, failed: 4 });
  });
});

describe('groupRejectedSenders', () => {
  const base = { slot_start_date_time: 1765324800, status: 'rejected', rejection_reason: 'source_address_mismatch' };

  it('counts requests per sender, type and reason, and validators once each', () => {
    const groups = groupRejectedSenders(
      [
        {
          ...base,
          position_in_block: 0,
          request_type: 'exit_request',
          source_address: '0xaa',
          validator_pubkey: '0x1',
        },
        {
          ...base,
          position_in_block: 1,
          request_type: 'exit_request',
          source_address: '0xaa',
          validator_pubkey: '0x1',
        },
        {
          ...base,
          position_in_block: 2,
          request_type: 'exit_request',
          source_address: '0xaa',
          validator_pubkey: '0x2',
        },
        {
          ...base,
          position_in_block: 0,
          request_type: 'consolidation',
          rejection_reason: 'target_not_compounding',
          source_address: '0xbb',
          validator_pubkey: '0x3',
        },
      ],
      []
    );

    expect(groups).toEqual([
      {
        sender: '0xaa',
        sources: [['0xaa', 3]],
        requestType: 'exit_request',
        rejectionReason: 'source_address_mismatch',
        requests: 3,
        validators: 2,
      },
      {
        sender: '0xbb',
        sources: [['0xbb', 1]],
        requestType: 'consolidation',
        rejectionReason: 'target_not_compounding',
        requests: 1,
        validators: 1,
      },
    ]);
  });

  it("names the account behind contracts' requests, and the source address where it isn't known", () => {
    const exit = { ...base, request_type: 'exit_request', source_address: '0xcc', validator_pubkey: '0x1' };
    const sent = { slot_start_date_time: base.slot_start_date_time, request_type: 'exit_request' };
    const groups = groupRejectedSenders(
      [
        { ...exit, position_in_block: 0, source_address: '0xdd' },
        ...[1, 2, 3, 4, 5, 6].map(position_in_block => ({ ...exit, position_in_block })),
        { ...exit, position_in_block: 1, request_type: 'withdrawal_request' },
      ],
      [
        ...[0, 1, 2].map(position_in_block => ({ ...sent, position_in_block, from_address: '0xaa' })),
        ...[3, 4].map(position_in_block => ({ ...sent, position_in_block, from_address: '0xbb' })),
        { ...sent, position_in_block: 6, from_address: '0xcc' },
      ]
    );
    expect(groups.map(g => [g.sender, g.requestType, g.requests, g.sources])).toEqual([
      [
        '0xaa',
        'exit_request',
        3,
        [
          ['0xcc', 2],
          ['0xdd', 1],
        ],
      ],
      ['0xbb', 'exit_request', 2, [['0xcc', 2]]],
      ['0xcc', 'exit_request', 2, [['0xcc', 2]]],
      ['0xcc', 'withdrawal_request', 1, [['0xcc', 1]]],
    ]);
  });

  it('groups deposits, which name no sender, by their withdrawal credentials', () => {
    const deposit = { ...base, request_type: 'deposit', rejection_reason: 'invalid_deposit', source_address: null };
    const groups = groupRejectedSenders(
      [
        { ...deposit, position_in_block: 0, withdrawal_credentials: '0x01aa', validator_pubkey: '0x1' },
        { ...deposit, position_in_block: 1, withdrawal_credentials: '0x01aa', validator_pubkey: '0x2' },
        { ...deposit, position_in_block: 2, withdrawal_credentials: '0x00bb', validator_pubkey: '0x3' },
      ],
      []
    );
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
    expect(groupRejectedSenders([request, { ...request }], []).map(g => g.requests)).toEqual([1]);
  });
});

describe('coveredStarts', () => {
  const at = (iso: string): number => Date.parse(iso) / 1000;
  const isoOf = (starts: number[]): string[] => starts.map(start => new Date(start * 1000).toISOString().slice(0, 13));
  const now = Date.parse('2026-12-17T06:30:00Z');

  it('ends with the day in progress, once the table has some of it', () => {
    const min = at('2026-01-01T00:00:00Z');
    expect(isoOf(coveredStarts('day', 3, { min, max: at('2026-12-17T03:00:00Z') }, now))).toEqual([
      '2026-12-15T00',
      '2026-12-16T00',
      '2026-12-17T00',
    ]);
    expect(isoOf(coveredStarts('day', 3, { min, max: at('2026-12-17T00:00:00Z') }, now))).toEqual([
      '2026-12-15T00',
      '2026-12-16T00',
    ]);
  });

  it('starts at the first day the table covers in full', () => {
    const bounds = { min: at('2026-12-15T08:00:00Z'), max: at('2026-12-17T03:00:00Z') };
    expect(isoOf(coveredStarts('day', 3, bounds, now))).toEqual(['2026-12-16T00', '2026-12-17T00']);
  });

  it('starts with the day the data starts in, for all of them', () => {
    const bounds = { min: at('2026-12-15T08:00:00Z'), max: at('2026-12-17T03:00:00Z') };
    expect(isoOf(coveredStarts('day', null, bounds, now))).toEqual(['2026-12-15T00', '2026-12-16T00', '2026-12-17T00']);
  });

  it('gives hours, up to the one the table has reached', () => {
    const bounds = { min: at('2026-01-01T00:00:00Z'), max: at('2026-12-17T04:10:00Z') };
    expect(isoOf(coveredStarts('hour', 4, bounds, now))).toEqual(['2026-12-17T03', '2026-12-17T04']);
  });
});
