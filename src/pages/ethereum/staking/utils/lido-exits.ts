import type {
  DimLidoNodeOperator,
  FctLidoExitRequestDaily,
  FctLidoValidatorExitOrderByExitTime,
} from '@/api/types.gen';
import { median } from '@/pages/ethereum/staking/utils/staking';

/** One Lido node operator's exit requests over a window */
export interface LidoOperatorExits {
  key: string;
  moduleId: number;
  operatorId: number;
  /** The name the operator registered onchain; undefined for modules that don't name operators */
  name?: string;
  requests: number;
  exits: number;
  /** Seconds from the first request to the exit, over exits in the window that followed a request */
  medianSeconds: number | null;
  longestSeconds: number | null;
}

const keyOf = (moduleId: number, operatorId: number): string => `${moduleId}:${operatorId}`;

/**
 * Each operator with requests or exits in the window, most requests first: requests and exits summed from the daily
 * rows, and the median and longest wait taken over the window's individual exits.
 */
export function lidoOperators(
  daily: FctLidoExitRequestDaily[],
  exits: FctLidoValidatorExitOrderByExitTime[],
  names: DimLidoNodeOperator[]
): LidoOperatorExits[] {
  const nameOf = new Map(names.map(n => [keyOf(n.staking_module_id ?? 0, n.node_operator_id ?? 0), n.name]));
  const rows = new Map<string, LidoOperatorExits>();
  const row = (moduleId: number, operatorId: number): LidoOperatorExits => {
    const key = keyOf(moduleId, operatorId);
    let found = rows.get(key);
    if (!found) {
      found = {
        key,
        moduleId,
        operatorId,
        name: nameOf.get(key) || undefined,
        requests: 0,
        exits: 0,
        medianSeconds: null,
        longestSeconds: null,
      };
      rows.set(key, found);
    }
    return found;
  };

  for (const d of daily) {
    const r = row(d.staking_module_id ?? 0, d.node_operator_id ?? 0);
    r.requests += d.exit_requests ?? 0;
    r.exits += d.exits ?? 0;
  }

  const waits = new Map<string, number[]>();
  for (const e of exits) {
    if (e.request_to_exit_seconds === null || e.request_to_exit_seconds === undefined) continue;
    const r = row(e.staking_module_id ?? 0, e.node_operator_id ?? 0);
    const list = waits.get(r.key) ?? [];
    list.push(e.request_to_exit_seconds);
    waits.set(r.key, list);
  }
  for (const [key, values] of waits) {
    const r = rows.get(key);
    if (!r) continue;
    r.medianSeconds = median(values);
    r.longestSeconds = Math.max(...values);
  }

  return [...rows.values()]
    .filter(r => r.requests > 0 || r.exits > 0 || r.medianSeconds !== null)
    .sort((a, b) => b.requests - a.requests || b.exits - a.exits || a.key.localeCompare(b.key));
}
