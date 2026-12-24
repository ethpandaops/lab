import { tally } from './scenario';

/** Counts of holders that share a pile, both ends included, or `Infinity` for both when the named holders fall short */
export interface PileColumn {
  from: number;
  to: number;
}

/** Fewest columns, so small counts keep their size, and most counts with a column of their own */
const MIN_COLUMNS = 5;
const MAX_COLUMNS = 30;
/** Share of runs few enough to share the last column when there are more counts than that */
const RARE = 0.05;
/** A digit of an axis label, the least space between two, and the gap that sets "None" apart from counts, in pixels */
const DIGIT = 7.2;
const SPACE = 2;
export const NONE_GAP = 30;

const sumOf = (values: number[]): number => values.reduce((sum, value) => sum + value, 0);

/**
 * The columns that show how many holders runs needed, with a column for each count. When there are too many, the few
 * runs furthest out share the last one, and at worst the counts past either end do. Runs where the named holders fall
 * short always have their own.
 */
export function pileColumns(needed: Array<number | null>, marks: Array<number | null>): PileColumn[] {
  const counts = tally(needed);
  const [usual] = counts;
  const marked = [...marks, usual?.holders ?? null].flatMap(n => n ?? []);
  const seen = [...marked, ...counts.flatMap(c => c.holders ?? [])];
  const [lowest, highest] = seen.length > 0 ? [Math.min(...seen), Math.max(...seen)] : [1, 1];
  const runsIn = (from: number, to: number): number =>
    sumOf(counts.map(({ holders, runs }) => (holders !== null && holders >= from && holders <= to ? runs : 0)));

  let from = Math.max(1, lowest - 1);
  let to = Math.max(from + MIN_COLUMNS - 1, highest);
  if (to - from >= MAX_COLUMNS) {
    to = Math.max(from + MIN_COLUMNS - 1, ...marked);
    while (runsIn(to + 1, highest) > RARE * needed.length) to++;
  }
  if (to - from >= MAX_COLUMNS) {
    const starts = Array.from({ length: to - from - MAX_COLUMNS + 2 }, (_, i) => from + i).filter(
      start => usual?.holders == null || (start <= usual.holders && usual.holders < start + MAX_COLUMNS)
    );
    const held = starts.map(start => runsIn(start, start + MAX_COLUMNS - 1));
    from = starts[held.indexOf(Math.max(...held))] ?? from;
    to = from + MAX_COLUMNS - 1;
  }
  const columns = Array.from({ length: to - from + 1 }, (_, i) => ({ from: from + i, to: from + i }));
  if (lowest < from) columns.unshift({ from: 0, to: from - 1 });
  if (highest > to) columns.push({ from: to + 1, to: Infinity });
  if (counts.some(c => c.holders === null)) columns.push({ from: Infinity, to: Infinity });
  return columns;
}

export const inColumn = ({ from, to }: PileColumn, holders: number | null): boolean =>
  holders === null ? from === Infinity : from <= holders && holders <= to;

export function columnLabel({ from, to }: PileColumn): string {
  if (from === Infinity) return 'None';
  if (to === Infinity) return `${from}+`;
  return from === to ? String(from) : `≤${to}`;
}

/**
 * The columns whose labels fit side by side in a chart this many pixels wide: the ones that aren't a single count, the
 * `tallest`, and others at even steps from it.
 */
export function labelledColumns(columns: PileColumn[], tallest: number, width: number): Set<number> {
  const isNone = (column: PileColumn | undefined): boolean => column?.from === Infinity;
  const each = (width - (columns.some(isNone) ? NONE_GAP : 0)) / columns.length;
  const halves = columns.map(column => (columnLabel(column).length * DIGIT) / 2);
  const single = columns.flatMap((c, i) => (c.from === c.to && !isNone(c) ? [i] : []));
  const step = Math.ceil((2 * Math.max(...single.map(i => halves[i] ?? 0)) + SPACE) / each);
  const apart = (a: number, b: number): number =>
    Math.abs(a - b) * each + (isNone(columns[a]) !== isNone(columns[b]) ? NONE_GAP : 0);
  const order = [
    ...columns.flatMap((_, i) => (single.includes(i) ? [] : [i])),
    tallest,
    ...single.filter(i => (i - tallest) % step === 0),
  ];
  const labelled = new Set<number>();
  for (const i of order) {
    if ([...labelled].every(other => apart(other, i) >= (halves[other] ?? 0) + (halves[i] ?? 0) + SPACE))
      labelled.add(i);
  }
  return labelled;
}
