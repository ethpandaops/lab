/** A whole number from `text`, the same every time, that tells different texts apart */
export function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 0x01000193);
  return value >>> 0;
}

/**
 * A number from 0 to 1 for `seed` in a run of a `set` of runs. It depends on nothing else, so changing a choice only
 * changes the result through that choice: raising a chance adds merges at the fork and never swaps them for others.
 */
export function draw(seed: number, run: number, set: number): number {
  let value = Math.imul(seed ^ Math.imul(run + 1, 0x9e3779b1) ^ Math.imul(set, 0x5bd1e995), 0x85ebca6b);
  value = Math.imul(value ^ (value >>> 16), 0xc2b2ae35);
  value = Math.imul(value ^ (value >>> 13), 0x27d4eb2f);
  return ((value ^ (value >>> 16)) >>> 0) / 2 ** 32;
}
