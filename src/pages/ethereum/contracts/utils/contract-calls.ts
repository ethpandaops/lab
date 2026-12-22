import type { DimContractOwner, FctAddressCallByCallerDaily, FctAddressCallDaily } from '@/api/types.gen';
import { truncateAddress } from '@/utils';

interface Caller {
  address: string;
  owner?: DimContractOwner;
  /** The owner or contract name, with the address when several callers share it, or the address alone */
  label: string;
  calls: number;
  /** Calls on each day of the window */
  byDay: number[];
}

export interface ContractCalls {
  /** UTC days of the window, ascending */
  days: string[];
  /** Every call to the contract */
  total: number;
  /** The largest callers, the most calls first */
  callers: Caller[];
  /** Calls from every other caller */
  rest: { calls: number; byDay: number[] };
}

/** The `limit` addresses with the most calls among `rows` */
export function largestCallers(rows: FctAddressCallByCallerDaily[], limit: number): string[] {
  const calls = new Map<string, number>();
  for (const { caller_address: caller, call_count: count } of rows) {
    if (caller) calls.set(caller, (calls.get(caller) ?? 0) + (count ?? 0));
  }
  return [...calls]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([caller]) => caller);
}

/**
 * A contract's calls over `days`. `totals` holds a row per call type and one with an empty type for all of them;
 * `callerRows` holds every row of the callers to rank, of which the `limit` largest are listed.
 */
export function summariseCalls(
  days: string[],
  totals: FctAddressCallDaily[],
  callerRows: FctAddressCallByCallerDaily[],
  owners: DimContractOwner[],
  limit: number
): ContractCalls {
  const dayIndex = new Map(days.map((day, i) => [day, i]));
  const totalByDay = days.map(() => 0);
  for (const row of totals) {
    const i = dayIndex.get(row.day_start_date ?? '');
    if (i !== undefined && row.call_type === '') totalByDay[i] = row.call_count ?? 0;
  }

  const byCaller = new Map<string, number[]>();
  for (const row of callerRows) {
    const i = dayIndex.get(row.day_start_date ?? '');
    if (i === undefined || !row.caller_address) continue;
    const byDay = byCaller.get(row.caller_address) ?? days.map(() => 0);
    byCaller.set(row.caller_address, byDay);
    byDay[i] = (byDay[i] ?? 0) + (row.call_count ?? 0);
  }

  const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);
  const ownerOf = new Map(owners.map(owner => [owner.contract_address?.toLowerCase(), owner]));
  const nameOf = (address: string): string | undefined => {
    const owner = ownerOf.get(address);
    return owner?.account_owner || owner?.contract_name || undefined;
  };
  const listed = [...byCaller]
    .map(([address, byDay]) => ({ address, byDay, calls: sum(byDay) }))
    .sort((a, b) => b.calls - a.calls)
    .slice(0, limit);
  const callers = listed.map(caller => {
    const name = nameOf(caller.address);
    const shared = name && listed.some(other => other !== caller && nameOf(other.address) === name);
    return {
      ...caller,
      owner: ownerOf.get(caller.address),
      label: [name, (!name || shared) && truncateAddress(caller.address)].filter(Boolean).join(' '),
    };
  });
  const restByDay = totalByDay.map((total, i) => Math.max(0, total - sum(callers.map(c => c.byDay[i] ?? 0))));

  return { days, total: sum(totalByDay), callers, rest: { calls: sum(restByDay), byDay: restByDay } };
}
