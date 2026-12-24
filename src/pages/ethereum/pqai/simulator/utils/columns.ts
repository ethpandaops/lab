import { tally } from './scenario';

/** Counts of holders that share a pile, both ends included. Runs where the named holders fall short need `Infinity` */
export interface PileColumn {
  from: number;
  to: number;
}

/** Fewest columns, so small counts keep their size, and most counts with a column of their own */
const MIN_COLUMNS = 5;
const MAX_COLUMNS = 16;
/** Share of runs few enough to share the last column, however far apart they are */
const RARE = 0.05;
/** A digit of an axis label, and the space between two, in pixels */
const DIGIT = 7.5;
const SPACE = 4;

const sumOf = (values: number[]): number => values.reduce((sum, value) => sum + value, 0);

/**
 * The columns that show how many holders runs needed, with the ones in `marks` in view: a column for each count, and at
 * either end one for all counts past it when there are too many, or too few runs that far out.
 */
export function pileColumns(needed: Array<number | null>, marks: Array<number | null>): PileColumn[] {
  const counts = tally(needed);
  const [usual] = counts;
  const marked = [...marks, usual?.holders ?? null].flatMap(n => n ?? []);
  const seen = [...marked, ...counts.flatMap(c => c.holders ?? [])];
  const [lowest, highest] = seen.length > 0 ? [Math.min(...seen), Math.max(...seen)] : [1, 1];
  const runsIn = (from: number, to: number): number =>
    sumOf(counts.map(({ holders, runs }) => ((holders ?? Infinity) >= from && (holders ?? Infinity) <= to ? runs : 0)));

  let from = Math.max(1, lowest - 1);
  let to = Math.max(from + MIN_COLUMNS - 1, ...marked);
  while (to < highest && (highest === to + 1 || runsIn(to + 1, Infinity) > RARE * needed.length)) to++;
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
  else if (counts.some(c => c.holders === null)) columns.push({ from: Infinity, to: Infinity });
  return columns;
}

export const inColumn = ({ from, to }: PileColumn, holders: number | null): boolean =>
  from <= (holders ?? Infinity) && (holders ?? Infinity) <= to;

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
  const each = width / columns.length;
  const halves = columns.map(column => (columnLabel(column).length * DIGIT) / 2);
  const single = columns.flatMap((c, i) => (c.from === c.to && c.from !== Infinity ? [i] : []));
  const step = Math.ceil((2 * Math.max(...single.map(i => halves[i] ?? 0)) + SPACE) / each);
  const order = [
    ...columns.flatMap((_, i) => (single.includes(i) ? [] : [i])),
    tallest,
    ...single.filter(i => (i - tallest) % step === 0),
  ];
  const labelled = new Set<number>();
  for (const i of order) {
    const fits = [...labelled].every(
      other => Math.abs(other - i) * each >= (halves[other] ?? 0) + (halves[i] ?? 0) + SPACE
    );
    if (fits) labelled.add(i);
  }
  return labelled;
}
