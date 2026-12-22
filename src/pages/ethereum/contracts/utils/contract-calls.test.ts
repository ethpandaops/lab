import { describe, expect, it } from 'vitest';
import { largestCallers, summariseCalls } from './contract-calls';

const A = '0xaaaaaa1111111111111111111111111111111111';
const B = '0xbbbbbb2222222222222222222222222222222222';
const C = '0xcccccc3333333333333333333333333333333333';
const call = (
  caller: string,
  day: string,
  type: string,
  count: number
): Parameters<typeof largestCallers>[0][number] => ({
  caller_address: caller,
  day_start_date: day,
  call_type: type,
  call_count: count,
});

describe('largestCallers', () => {
  it('ranks callers by their calls over every day and call type, not by their biggest row', () => {
    const rows = [
      call(A, '2026-09-01', 'CALL', 50),
      call(B, '2026-09-01', 'CALL', 30),
      call(B, '2026-09-01', 'STATICCALL', 15),
      call(B, '2026-09-02', 'CALL', 10),
      call(C, '2026-09-02', 'CALL', 5),
    ];
    expect(largestCallers(rows, 2)).toEqual([B, A]);
  });
});

describe('summariseCalls', () => {
  const days = ['2026-09-01', '2026-09-02', '2026-09-03'];
  const total = (day: string, type: string, count: number): Parameters<typeof summariseCalls>[1][number] => ({
    day_start_date: day,
    call_type: type,
    call_count: count,
  });
  const calls = summariseCalls(
    days,
    [
      total('2026-09-01', '', 100),
      total('2026-09-01', 'CALL', 60),
      total('2026-09-01', 'STATICCALL', 40),
      total('2026-09-03', '', 8),
    ],
    [
      call(A, '2026-09-01', 'CALL', 20),
      call(B, '2026-09-01', 'CALL', 30),
      call(B, '2026-09-01', 'STATICCALL', 15),
      call(A, '2026-09-03', 'CALL', 8),
    ],
    [
      { contract_address: A, account_owner: 'Uniswap' },
      { contract_address: B, account_owner: null, contract_name: 'Router' },
    ],
    10
  );

  it('counts each call once and leaves everyone else the remainder', () => {
    expect(calls.total).toBe(108);
    expect(calls.callers.map(c => [c.label, c.calls, c.byDay])).toEqual([
      ['Router', 45, [45, 0, 0]],
      ['Uniswap', 28, [20, 0, 8]],
    ]);
    expect(calls.rest).toEqual({ calls: 35, byDay: [35, 0, 0] });
  });

  it('lists the callers with the most calls over every day, not on their biggest one', () => {
    const { callers, rest } = summariseCalls(
      days,
      [total('2026-09-01', '', 60), total('2026-09-02', '', 40)],
      [
        call(A, '2026-09-01', 'CALL', 30),
        call(B, '2026-09-01', 'CALL', 20),
        call(B, '2026-09-02', 'CALL', 20),
        call(C, '2026-09-01', 'CALL', 5),
      ],
      [],
      1
    );
    expect(callers.map(c => [c.address, c.calls])).toEqual([[B, 40]]);
    expect(rest).toEqual({ calls: 60, byDay: [40, 20, 0] });
  });

  it('tells callers with the same owner apart', () => {
    const owner = (address: string): Parameters<typeof summariseCalls>[3][number] => ({
      contract_address: address,
      account_owner: 'Uniswap',
    });
    const { callers } = summariseCalls(
      days,
      [],
      [call(A, '2026-09-01', 'CALL', 3), call(B, '2026-09-01', 'CALL', 2), call(C, '2026-09-01', 'CALL', 1)],
      [owner(A), owner(B)],
      10
    );
    expect(callers.map(c => c.label)).toEqual(['Uniswap 0xaaaa...1111', 'Uniswap 0xbbbb...2222', '0xcccc...3333']);
  });
});
