import type { SimulationResult } from './simulation';
import type { CoreLine } from '@/pages/ethereum/pqai/simulator/components/CoreLines';

/** Holder shares largest first, as indexes into the charted holders */
export const orderOf = (shares: Float32Array): number[] =>
  Array.from(shares, (_, k) => k)
    .filter(k => (shares[k] ?? 0) > 0)
    .sort((a, b) => (shares[b] ?? 0) - (shares[a] ?? 0));

/** One holder's share of the core in every run, or zeros when it isn't among the holders the engine keeps */
export function holderRuns(result: SimulationResult, id: string): Float32Array {
  const runs = result.runs.length;
  const kept = result.shares.length / runs;
  const at = result.holders.slice(0, kept).findIndex(h => h.entity === id);
  return Float32Array.from({ length: runs }, (_, run) => (at < 0 ? 0 : (result.shares[run * kept + at] ?? 0)));
}

/** How many leading holders decide which runs sit together */
const GROUP_DEPTH = 4;

/** Runs grouped by who leads, then by who comes second and so on, the most common first, and by the leader's share */
function grouped(lines: CoreLine[], depth = 0): CoreLine[] {
  if (depth === GROUP_DEPTH || lines.length < 2) {
    const lead = (line: CoreLine): number => line.shares[line.order[0] ?? 0] ?? 0;
    return [...lines].sort((a, b) => lead(b) - lead(a) || a.run - b.run);
  }
  const groups = new Map<number, CoreLine[]>();
  for (const line of lines) {
    const holder = line.order[depth] ?? -1;
    const group = groups.get(holder);
    if (group) group.push(line);
    else groups.set(holder, [line]);
  }
  return [...groups]
    .sort(([a, x], [b, y]) => y.length - x.length || a - b)
    .flatMap(([, group]) => grouped(group, depth + 1));
}

/**
 * Every run as a line of `charted` holders' shares. Runs led by the same holders in the same order sit together, so the
 * block reads as a few bands instead of noise.
 */
export function coreLines(result: SimulationResult, charted: readonly string[]): CoreLine[] {
  const byHolder = charted.map(id => holderRuns(result, id));
  return grouped(
    result.runs.map((_, run): CoreLine => {
      const shares = Float32Array.from(byHolder, own => own[run] ?? 0);
      return { run, shares, order: orderOf(shares) };
    })
  );
}
