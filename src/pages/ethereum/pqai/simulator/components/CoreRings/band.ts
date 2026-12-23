import type { CoreLine, RingPart } from './CoreRings.types';

/** Strength of holders that don't pass the mark, and of any while a reader looks at another one */
const QUIET = 0.6;
const FAINT = 0.12;
/** Closer than this to where it is heading, a value has arrived */
const NEAR = 0.0008;

/** Parts at the end of every line that aren't one holder, the same ones in every view */
const SHARED = 3;

/** Lines as one block of numbers: where each part of each line starts and ends, and its strength */
export interface Band {
  ids: string[];
  lines: number;
  starts: Float32Array;
  ends: Float32Array;
  strengths: Float32Array;
}

/** Lines as they should look: full colour for the holders in focus, and quiet for the others */
export function bandOf(lines: CoreLine[], parts: RingPart[], holder: string | null): Band {
  const width = parts.length;
  const band: Band = {
    ids: parts.map(p => p.id),
    lines: lines.length,
    starts: new Float32Array(lines.length * width),
    ends: new Float32Array(lines.length * width),
    strengths: new Float32Array(lines.length * width),
  };
  lines.forEach((line, row) => {
    for (let k = 0; k < width; k++) {
      const at = row * width + k;
      const start = line.starts[k] ?? 0;
      band.starts[at] = start;
      band.ends[at] = start + (line.shares[k] ?? 0);
      band.strengths[at] = holder === null ? (line.lit[k] === 1 ? 1 : QUIET) : parts[k]?.id === holder ? 1 : FAINT;
    }
  });
  return band;
}

/**
 * What is on screen, in the shape of `target`. Each line starts from the one drawn in its place, even when there were
 * more or fewer of them. A holder moves from its own place, or in a view of other holders from the place of the one it
 * follows, and a part with none to follow opens from nothing.
 */
export function inShapeOf(target: Band, shown: Band): Band {
  const width = target.ids.length;
  const sameHolders = shown.ids.length === width && target.ids.every(id => shown.ids.includes(id));
  const from = target.ids.map((id, k) =>
    sameHolders || k >= width - SHARED ? shown.ids.indexOf(id) : k < shown.ids.length - SHARED ? k : -1
  );
  const same = target.lines === shown.lines && from.every((slot, k) => slot === k) && shown.ids.length === width;
  if (same) return shown;
  const band: Band = {
    ids: target.ids,
    lines: target.lines,
    starts: new Float32Array(target.starts.length),
    ends: new Float32Array(target.starts.length),
    strengths: Float32Array.from(target.strengths),
  };
  for (let row = 0; row < target.lines; row++) {
    const was = Math.floor((row * shown.lines) / target.lines) * shown.ids.length;
    for (let k = 0; k < width; k++) {
      const at = row * width + k;
      const slot = from[k] ?? -1;
      const middle = ((target.starts[at] ?? 0) + (target.ends[at] ?? 0)) / 2;
      band.starts[at] = slot < 0 ? middle : (shown.starts[was + slot] ?? 0);
      band.ends[at] = slot < 0 ? middle : (shown.ends[was + slot] ?? 0);
      if (slot >= 0) band.strengths[at] = shown.strengths[was + slot] ?? 0;
    }
  }
  return band;
}

/** Moves every value `part` of the way to `target`, and says whether they have all arrived */
export function advance(shown: Band, target: Band, part: number): boolean {
  let settled = true;
  for (const field of ['starts', 'ends', 'strengths'] as const) {
    const [now, to] = [shown[field], target[field]];
    for (let i = 0; i < to.length; i++) {
      const [at, goal] = [now[i] ?? 0, to[i] ?? 0];
      const left = goal - at;
      if (left === 0) continue;
      const arrives = part >= 1 || (left < NEAR && left > -NEAR);
      now[i] = arrives ? goal : at + left * part;
      if (!arrives) settled = false;
    }
  }
  return settled;
}
