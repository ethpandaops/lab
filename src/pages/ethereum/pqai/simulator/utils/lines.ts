import { UNATTRIBUTED } from '@/pages/ethereum/entities/utils/labels';
import { isAggregate } from '@/pages/ethereum/pqai/orbit/utils/core';
import type { CoreLine } from '@/pages/ethereum/pqai/simulator/components/CoreRings';

import type { SimulationResult } from './simulation';
import type { TodayCore } from './today';

/** Parts of a line for holders without one of their own: the ones among the fewest that pass the mark, and the others */
export const MORE = 'more';
export const REST = 'rest';

/** Sorts runs where no known holders pass the mark last */
const NONE = Number.MAX_SAFE_INTEGER;
/** Share of the runs averaged into a ring, few enough that the band keeps its grain and no ring sticks out alone */
const SMOOTHED = 0.05;

/** Every holder's share of one core, and how many of the largest it takes to pass the mark */
interface Core {
  run: number;
  needed: number | null;
  holders: Array<{ id: string; share: number }>;
}

/**
 * One core split among `parts` from twelve o'clock: first the fewest holders that pass the mark, then the rest, each
 * lot in the order of `parts`. A holder keeps its place from ring to ring, and the lit ones always end just past the
 * mark.
 */
function lineOf({ run, needed, holders }: Core, parts: readonly string[]): CoreLine {
  const at = new Map(parts.map((id, k) => [id, k]));
  const passing = new Set(
    holders
      .filter(h => !isAggregate(h.id))
      .sort((a, b) => b.share - a.share)
      .slice(0, needed ?? 0)
      .map(h => h.id)
  );
  const shares = new Float32Array(parts.length);
  const lit = new Uint8Array(parts.length);
  let left = 1;
  for (const { id, share } of holders) {
    const passes = passing.has(id);
    const k = at.get(id) ?? (passes ? at.get(MORE) : undefined);
    if (k === undefined) continue;
    shares[k] = (shares[k] ?? 0) + share;
    if (passes) lit[k] = 1;
    left -= share;
  }
  shares[at.get(REST) ?? 0] = Math.max(0, left);

  const starts = new Float32Array(parts.length);
  let end = 0;
  for (const passes of [1, 0]) {
    for (let k = 0; k < parts.length; k++) {
      if (lit[k] !== passes) continue;
      starts[k] = end;
      end += shares[k] ?? 0;
    }
  }
  return { run, shares, starts, lit };
}

/** The core as it would be with today's validators */
export const todayLine = (today: TodayCore, parts: readonly string[], focus: number): CoreLine =>
  lineOf(
    {
      run: -1,
      needed: today.needed[focus] ?? null,
      holders: today.entities.map(e => ({ id: e.entity, share: e.coreEth / today.coreEth })),
    },
    parts
  );

/** Lines in which the same holders pass, each averaged with its nearest neighbours on both sides */
function smoothed(lines: CoreLine[], most: number): CoreLine[] {
  return lines.map((line, i) => {
    const near = Math.min(most, i, lines.length - 1 - i);
    const mean = (of: 'shares' | 'starts'): Float32Array =>
      line[of].map((_, k) => {
        let sum = 0;
        for (let other = i - near; other <= i + near; other++) sum += lines[other]?.[of][k] ?? 0;
        return sum / (2 * near + 1);
      });
    return { ...line, shares: mean('shares'), starts: mean('starts') };
  });
}

/**
 * Every run as a line, fewest holders needed first. Within a count, runs where the same holders pass the mark sit
 * together, the most common first, from the largest share of the first holder to the smallest.
 */
export function coreLines(result: SimulationResult, parts: readonly string[], focus: number): CoreLine[] {
  const kept = result.shares.length / result.runs.length;
  const ids = result.holders.slice(0, kept).map(h => h.entity);
  const groups = new Map<string, { needed: number; lines: CoreLine[] }>();
  result.runs.forEach((r, run) => {
    const needed = r.needed[focus] ?? null;
    const holders = ids.map((id, i) => ({ id, share: result.shares[run * kept + i] ?? 0 }));
    const line = lineOf({ run, needed, holders }, parts);
    const key = `${needed} ${line.lit.join('')}`;
    const group = groups.get(key) ?? { needed: needed ?? NONE, lines: [] };
    group.lines.push(line);
    groups.set(key, group);
  });
  const most = Math.floor((result.runs.length * SMOOTHED) / 2);
  return [...groups.values()]
    .sort((a, b) => a.needed - b.needed || b.lines.length - a.lines.length)
    .flatMap(({ lines }) => {
      const first = lines[0]?.lit.indexOf(1) ?? 0;
      const lead = (line: CoreLine): number => line.shares[first] ?? 0;
      return smoothed(
        lines.sort((a, b) => lead(b) - lead(a) || a.run - b.run),
        most
      );
    });
}

/** Parts in the order they are drawn: holders by their middle share, then the two without a holder of their own */
export const partsOrder = (result: SimulationResult, charted: readonly string[]): string[] => [
  ...result.holders.map(h => h.entity).filter(id => charted.includes(id)),
  MORE,
  REST,
  UNATTRIBUTED,
];

/** One holder's share of the core in every run, or zeros when it isn't among the holders the engine keeps */
export function holderRuns(result: SimulationResult, id: string): Float32Array {
  const runs = result.runs.length;
  const kept = result.shares.length / runs;
  const at = result.holders.slice(0, kept).findIndex(h => h.entity === id);
  return Float32Array.from({ length: runs }, (_, run) => (at < 0 ? 0 : (result.shares[run * kept + at] ?? 0)));
}
