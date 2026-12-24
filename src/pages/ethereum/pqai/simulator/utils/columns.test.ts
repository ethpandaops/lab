import { describe, expect, it } from 'vitest';

import { columnLabel, inColumn, labelledColumns, pileColumns } from './columns';

/** Runs by how many holders they needed, as `[holders, runs]` */
const runs = (...counts: Array<[holders: number | null, runs: number]>): Array<number | null> =>
  counts.flatMap(([holders, times]) => Array.from({ length: times }, () => holders));
const labels = (needed: Array<number | null>, ...marks: Array<number | null>): string[] =>
  pileColumns(needed, marks).map(columnLabel);
const upTo = (from: number, to: number): string[] => Array.from({ length: to - from + 1 }, (_, i) => String(from + i));

describe('pileColumns', () => {
  it('gives each count its own column, and at least five of them', () => {
    expect(labels(runs([2, 10]), 1)).toEqual(upTo(1, 5));
    expect(labels(runs([4, 30], [5, 480], [6, 390], [7, 90], [8, 10]), 3)).toEqual(upTo(2, 8));
    expect(labels(runs([2, 9], [null, 1]), 3)).toEqual([...upTo(1, 5), 'None']);
  });

  it('keeps every count while they fit, and lets the few runs far out share a column when they do not', () => {
    const near: Array<[number, number]> = [
      [4, 500],
      [5, 480],
      [7, 60],
      [31, 2],
    ];
    expect(labels(runs(...near), 3)).toEqual(upTo(2, 31));
    const far = runs(...near, [90, 1], [365, 1]);
    expect(labels(far, 3)).toEqual([...upTo(2, 7), '8+']);
    // Not when today's or a pinned count is among them
    expect(labels(far, 3, 9)).toEqual([...upTo(2, 9), '10+']);
  });

  it('never counts runs where named holders fall short as needing more of them', () => {
    const holding = (needed: Array<number | null>, holders: number | null): string[] =>
      pileColumns(needed, [3, null])
        .filter(c => inColumn(c, holders))
        .map(columnLabel);
    const fits = runs([3, 150], [8, 15], [30, 15], [null, 20]);
    expect(labels(fits, 3)).toEqual([...upTo(2, 30), 'None']);
    expect([holding(fits, 30), holding(fits, null)]).toEqual([['30'], ['None']]);
    // Too many of them for a rare tail, so the window moves
    const wide = runs([3, 150], [8, 15], [40, 15], [null, 20]);
    expect(labels(wide, 3)).toEqual([...upTo(2, 31), '32+', 'None']);
    expect([holding(wide, 40), holding(wide, null)]).toEqual([['32+'], ['None']]);
    expect(labels(runs([4, 990], [365, 5], [null, 1]))).toEqual([...upTo(3, 7), '8+', 'None']);
  });

  it('shows where most runs are when they are spread wide', () => {
    const wide = runs(...Array.from({ length: 60 }, (_, i): [number, number] => [10 + i, i === 25 ? 40 : 10]));
    const columns = pileColumns(wide, [3]);
    expect(columns).toHaveLength(32);
    expect(columns.filter(c => inColumn(c, 35)).map(columnLabel)).toEqual(['35']);
    expect(columns.filter(c => inColumn(c, 3))).toEqual([columns[0]]);
    for (const n of new Set(wide)) expect(columns.filter(c => inColumn(c, n))).toHaveLength(1);
  });
});

describe('labelledColumns', () => {
  const shown = (needed: Array<number | null>, tallest: string, width: number): string[] => {
    const columns = pileColumns(needed, []);
    const all = columns.map(columnLabel);
    return [...labelledColumns(columns, all.indexOf(tallest), width)].sort((a, b) => a - b).map(i => all[i] ?? '');
  };

  it('keeps the tallest and the columns of many counts, and leaves out what would run into them', () => {
    const wide = runs(...Array.from({ length: 16 }, (_, i): [number, number] => [2 + i, 60]), [40, 1], [365, 1]);
    expect(shown(wide, '5', 118)).toEqual(['2', '5', '8', '11', '14', '18+']);
    expect(shown(wide, '5', 74)).toEqual(['1', '5', '9', '13', '18+']);
    expect(shown(runs([2, 9], [null, 1]), '2', 118)).toEqual(['1', '2', '3', '4', '5', 'None']);
  });
});
